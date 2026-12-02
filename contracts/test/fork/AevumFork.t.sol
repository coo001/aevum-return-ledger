// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {Checkout} from "../../src/Checkout.sol";
import {ReturnLedger} from "../../src/ReturnLedger.sol";
import {Signing} from "../Signing.sol";

interface ITUSD8 is IERC20 {
    function DOMAIN_SEPARATOR() external view returns (bytes32);
    function authorizationState(address, bytes32) external view returns (bool);
}

/// @notice Runs Checkout against the REAL tUSD8 on a local fork of Aevum testnet. No funds needed:
///         `deal` writes a balance into the fork only.
///         Run with: make test-fork   (or: forge test --match-path 'test/fork/*' --fork-url aevum --evm-version shanghai)
contract AevumForkTest is Test {
    ITUSD8 constant TUSD8 = ITUSD8(0x456569838f1d43009A91ebA4263147Afd7233483);

    function setUp() public {
        try vm.activeFork() returns (uint256) {
            assertEq(block.chainid, 44005, "run with --fork-url aevum");
        } catch {
            vm.skip(true, "Aevum fork required");
        }
    }

    function test_realTusd8_domain() public view {
        bytes32 expected = keccak256(
            abi.encode(
                keccak256(
                    "EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"
                ),
                keccak256("tUSD8"),
                keccak256("2"),
                uint256(44005),
                address(TUSD8)
            )
        );
        assertEq(TUSD8.DOMAIN_SEPARATOR(), expected);
    }

    function test_realTusd8_payWithAuthorization() public {
        address merchant = makeAddr("merchant");
        (address buyer, uint256 key) = makeAddrAndKey("buyer");
        Checkout checkout = new Checkout(TUSD8, merchant);
        deal(address(TUSD8), buyer, 10e6);

        bytes32 orderId = keccak256("fork-order");
        uint256 deadline = block.timestamp + 1 hours;
        Signing.Auth memory a = Signing.Auth({
            from: buyer,
            to: address(checkout),
            value: 5e6,
            validAfter: 0,
            validBefore: deadline,
            nonce: checkout.authorizationNonce(orderId)
        });
        (uint8 v, bytes32 r, bytes32 s) = Signing.signReceive(vm, key, TUSD8.DOMAIN_SEPARATOR(), a);

        vm.prank(makeAddr("relayer"));
        checkout.payWithAuthorization(orderId, buyer, 5e6, 0, deadline, v, r, s);

        assertEq(TUSD8.balanceOf(merchant), 5e6);
        assertEq(TUSD8.balanceOf(buyer), 5e6);
        assertTrue(TUSD8.authorizationState(buyer, checkout.authorizationNonce(orderId)));
    }

    function test_realTusd8_approveAndPay() public {
        address merchant = makeAddr("merchant");
        address buyer = makeAddr("buyer");
        Checkout checkout = new Checkout(TUSD8, merchant);
        deal(address(TUSD8), buyer, 10e6);

        vm.startPrank(buyer);
        TUSD8.approve(address(checkout), 3e6);
        checkout.pay(keccak256("fork-order-2"), 3e6);
        vm.stopPrank();

        assertEq(TUSD8.balanceOf(merchant), 3e6);
    }

    function test_realTusd8_returnLedgerPaymentClaimAndNetSettlement() public {
        address merchant = makeAddr("ledger-fork-merchant");
        address recipient = makeAddr("ledger-fork-recipient");
        address agent = makeAddr("ledger-fork-agent");
        address relayer = makeAddr("ledger-fork-relayer");
        (address buyer, uint256 fixture) = makeAddrAndKey("ledger-fork-buyer-fixture");
        deal(address(TUSD8), buyer, 1_200_000);
        ReturnLedger ledger = new ReturnLedger(TUSD8);

        vm.startPrank(merchant);
        bytes32 id = ledger.createOrder("FORK-01", 1_200_000, block.timestamp + 1 hours, 8 minutes);
        ledger.grantSession(agent, 250_000, 300_000, block.timestamp + 1 hours);
        vm.stopPrank();

        _submitLedgerPayment(ledger, id, buyer, recipient, relayer, fixture);
        assertEq(TUSD8.balanceOf(address(ledger)), 1_200_000);
        assertEq(TUSD8.balanceOf(merchant), 0);
        assertEq(TUSD8.balanceOf(buyer), 0);
        assertEq(ledger.getOrder(id).refundRecipient, recipient);

        _submitLedgerClaim(ledger, id, recipient, relayer, fixture);
        vm.prank(agent);
        assertEq(uint256(ledger.executeRefund(id, "R-01", 1)), uint256(ReturnLedger.RefundDecision.Executed));
        assertEq(ledger.getDailySpent(merchant), 200_000);
        vm.prank(buyer);
        ledger.requestRefund(id, "R-02", 150_000);
        vm.prank(agent);
        assertEq(
            uint256(ledger.executeRefund(id, "R-02", 1)), uint256(ReturnLedger.RefundDecision.DailyLimit)
        );
        assertEq(TUSD8.balanceOf(recipient), 200_000);

        vm.prank(merchant);
        ledger.approveRefund(id, "R-02");
        vm.warp(ledger.getOrder(id).returnsUntil);
        ledger.release(id);
        assertEq(TUSD8.balanceOf(recipient), 350_000);
        assertEq(TUSD8.balanceOf(merchant), 850_000);
        assertEq(TUSD8.balanceOf(address(ledger)), 0);
    }

    function _submitLedgerPayment(
        ReturnLedger ledger,
        bytes32 id,
        address buyer,
        address recipient,
        address relayer,
        uint256 fixture
    ) private {
        Signing.Auth memory payment = Signing.Auth({
            from: buyer,
            to: address(ledger),
            value: 1_200_000,
            validAfter: 0,
            validBefore: block.timestamp + 5 minutes,
            nonce: ledger.authorizationNonce(id, recipient)
        });
        (uint8 v, bytes32 r, bytes32 s) = Signing.signReceive(vm, fixture, TUSD8.DOMAIN_SEPARATOR(), payment);
        vm.prank(relayer);
        ledger.payWithAuthorization(
            id, buyer, recipient, ReturnLedger.PaymentAuthorization(0, payment.validBefore, v, r, s)
        );
        assertTrue(TUSD8.authorizationState(buyer, payment.nonce));
    }

    function _submitLedgerClaim(
        ReturnLedger ledger,
        bytes32 id,
        address recipient,
        address relayer,
        uint256 fixture
    ) private {
        uint256 deadline = block.timestamp + 2 minutes;
        bytes32 domain = keccak256(
            abi.encode(
                keccak256(
                    "EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"
                ),
                keccak256("Return Ledger"),
                keccak256("3"),
                block.chainid,
                address(ledger)
            )
        );
        bytes32 claim = keccak256(
            abi.encode(
                keccak256(
                    "RefundClaim(bytes32 orderId,bytes32 claimId,uint256 amount,address refundRecipient,uint256 validBefore)"
                ),
                id,
                bytes32("R-01"),
                uint256(200_000),
                recipient,
                deadline
            )
        );
        (uint8 v, bytes32 r, bytes32 s) =
            vm.sign(fixture, keccak256(abi.encodePacked("\x19\x01", domain, claim)));
        vm.prank(relayer);
        ledger.requestRefundWithSignature(id, "R-01", 200_000, deadline, abi.encodePacked(r, s, v));
    }
}
