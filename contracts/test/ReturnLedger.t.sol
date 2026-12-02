// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {Vm} from "forge-std/Vm.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {MockUSD8} from "../src/mocks/MockUSD8.sol";
import {Signing} from "./Signing.sol";
import {ReturnLedger} from "../src/ReturnLedger.sol";

contract ReturnLedgerTest is Test {
    address private constant MERCHANT = address(0x1001);
    address private constant BUYER = address(0x1002);
    address private constant RECIPIENT = address(0x1003);
    address private constant AGENT = address(0x1004);
    address private constant OTHER = address(0x1005);
    address private constant OTHER_AGENT = address(0x1006);

    bytes32 private constant ORDER_REF = "ORDER-01";
    bytes32 private constant CLAIM_A = "RETURN-01";
    bytes32 private constant CLAIM_B = "RETURN-02";
    uint256 private constant PRICE = 1_200_000;
    uint256 private constant RETURN_WINDOW = 8 minutes;

    bytes32 private constant DOMAIN_TYPEHASH =
        keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)");
    bytes32 private constant CLAIM_TYPEHASH = keccak256(
        "RefundClaim(bytes32 orderId,bytes32 claimId,uint256 amount,address refundRecipient,uint256 validBefore)"
    );

    MockUSD8 private token;
    ReturnLedger private ledger;
    bytes32 private orderId;
    address private signedBuyer;
    uint256 private buyerFixture;

    function setUp() public {
        vm.warp(11 days - 10 minutes);
        token = new MockUSD8();
        ledger = new ReturnLedger(token);
        token.mint(BUYER, PRICE * 2);
        (signedBuyer, buyerFixture) = makeAddrAndKey("return-ledger-foundry-fixture");
        token.mint(signedBuyer, PRICE * 2);

        vm.prank(MERCHANT);
        orderId = ledger.createOrder(ORDER_REF, PRICE, block.timestamp + 1 hours, RETURN_WINDOW);
    }

    function test_checkoutWithoutRegisteredBuyerLocksExactAmountAndRecipient() public {
        _pay(orderId, BUYER, RECIPIENT);

        ReturnLedger.Order memory order = ledger.getOrder(orderId);
        assertEq(order.merchant, MERCHANT);
        assertEq(order.buyer, BUYER);
        assertEq(order.refundRecipient, RECIPIENT);
        assertEq(order.amount, PRICE);
        assertEq(order.returnsUntil, block.timestamp + RETURN_WINDOW);
        assertEq(token.balanceOf(address(ledger)), PRICE);
        assertEq(token.balanceOf(BUYER), PRICE);
        assertEq(token.balanceOf(MERCHANT), 0);
        assertEq(token.allowance(BUYER, address(ledger)), 0);
    }

    function test_sameWalletCanCreateAndPayItsOwnOrder() public {
        token.mint(MERCHANT, PRICE);
        _pay(orderId, MERCHANT, MERCHANT);
        assertEq(ledger.getOrder(orderId).buyer, MERCHANT);
        assertEq(ledger.getOrder(orderId).refundRecipient, MERCHANT);
        assertEq(token.balanceOf(address(ledger)), PRICE);
    }

    function test_singlePaymentCannotBeReplaced() public {
        _pay(orderId, BUYER, RECIPIENT);
        vm.prank(OTHER);
        vm.expectRevert(ReturnLedger.AlreadyPaid.selector);
        ledger.pay(orderId, OTHER);
        assertEq(ledger.getOrder(orderId).refundRecipient, RECIPIENT);
        assertEq(token.balanceOf(address(ledger)), PRICE);
    }

    function test_badOrderInputsAndDuplicateCannotOverwrite() public {
        vm.startPrank(MERCHANT);
        vm.expectRevert(ReturnLedger.DuplicateOrder.selector);
        ledger.createOrder(ORDER_REF, 1, block.timestamp + 1 hours, RETURN_WINDOW);
        vm.expectRevert(ReturnLedger.InvalidReference.selector);
        ledger.createOrder(bytes32(0), PRICE, block.timestamp + 1 hours, RETURN_WINDOW);
        vm.expectRevert(ReturnLedger.InvalidAmount.selector);
        ledger.createOrder("EMPTY", 0, block.timestamp + 1 hours, RETURN_WINDOW);
        vm.expectRevert(ReturnLedger.InvalidPayDeadline.selector);
        ledger.createOrder("EXPIRED", PRICE, block.timestamp, RETURN_WINDOW);
        vm.expectRevert(ReturnLedger.InvalidReturnWindow.selector);
        ledger.createOrder("WINDOW", PRICE, block.timestamp + 1 hours, 30 days + 1);
        vm.stopPrank();
        assertEq(ledger.getOrder(orderId).amount, PRICE);
        assertEq(ledger.getOrder(orderId).returnWindow, RETURN_WINDOW);
    }

    function test_payRejectsUnknownOrderExpiredLinkAndInvalidRecipient() public {
        vm.startPrank(BUYER);
        vm.expectRevert(ReturnLedger.UnknownOrder.selector);
        ledger.pay("UNKNOWN", RECIPIENT);
        vm.expectRevert(ReturnLedger.InvalidRecipient.selector);
        ledger.pay(orderId, address(0));
        vm.expectRevert(ReturnLedger.InvalidRecipient.selector);
        ledger.pay(orderId, address(ledger));
        vm.warp(ledger.getOrder(orderId).payBefore);
        vm.expectRevert(ReturnLedger.PaymentExpired.selector);
        ledger.pay(orderId, RECIPIENT);
        vm.stopPrank();
        assertEq(token.balanceOf(address(ledger)), 0);
    }

    function test_payRetriesAfterMissingAllowanceWithoutPersistingRecipient() public {
        vm.prank(BUYER);
        vm.expectRevert();
        ledger.pay(orderId, OTHER);

        ReturnLedger.Order memory order = ledger.getOrder(orderId);
        assertEq(order.buyer, address(0));
        assertEq(order.refundRecipient, address(0));
        assertEq(order.returnsUntil, 0);
        assertEq(token.balanceOf(address(ledger)), 0);
        _pay(orderId, BUYER, RECIPIENT);
        assertEq(ledger.getOrder(orderId).refundRecipient, RECIPIENT);
        assertEq(token.balanceOf(address(ledger)), PRICE);
    }

    function test_relayerFundsGasWhileBuyerSignsPaymentAndClaim() public {
        ReturnLedger.PaymentAuthorization memory auth =
            _signPayment(orderId, RECIPIENT, PRICE, block.timestamp + 5 minutes);
        _submitPayment(orderId, RECIPIENT, auth);
        assertEq(ledger.getOrder(orderId).buyer, signedBuyer);
        assertEq(ledger.getOrder(orderId).refundRecipient, RECIPIENT);
        assertEq(token.balanceOf(address(ledger)), PRICE);
        assertEq(token.balanceOf(OTHER), 0);
        assertEq(signedBuyer.balance, 0);
        assertEq(token.allowance(signedBuyer, address(ledger)), 0);
        assertTrue(token.authorizationState(signedBuyer, ledger.authorizationNonce(orderId, RECIPIENT)));

        uint256 validBefore = block.timestamp + 3 minutes;
        bytes memory signature = _signClaim(buyerFixture, orderId, CLAIM_A, 200_000, RECIPIENT, validBefore);
        vm.prank(OTHER);
        ledger.requestRefundWithSignature(orderId, CLAIM_A, 200_000, validBefore, signature);
        assertEq(ledger.getClaim(orderId, CLAIM_A).amount, 200_000);
        assertEq(token.balanceOf(address(ledger)), PRICE);

        _grant(AGENT, 250_000, 300_000, block.timestamp + 6 minutes);
        assertEq(uint256(_execute(CLAIM_A)), uint256(ReturnLedger.RefundDecision.Executed));
        assertEq(token.balanceOf(RECIPIENT), 200_000);
    }

    function test_paymentSignatureBindsOrderRecipientAmountAndCannotReplay() public {
        vm.prank(MERCHANT);
        bytes32 second = ledger.createOrder("ORDER-02", PRICE, block.timestamp + 1 hours, RETURN_WINDOW);
        uint256 deadline = block.timestamp + 5 minutes;
        ReturnLedger.PaymentAuthorization memory auth = _signPayment(orderId, RECIPIENT, PRICE, deadline);
        vm.expectRevert(MockUSD8.InvalidSignature.selector);
        _submitPayment(second, RECIPIENT, auth);
        vm.expectRevert(MockUSD8.InvalidSignature.selector);
        _submitPayment(orderId, OTHER, auth);

        ReturnLedger.PaymentAuthorization memory wrongAmount =
            _signPayment(orderId, RECIPIENT, PRICE + 1, deadline);
        vm.expectRevert(MockUSD8.InvalidSignature.selector);
        _submitPayment(orderId, RECIPIENT, wrongAmount);
        assertEq(ledger.getOrder(orderId).buyer, address(0));
        assertEq(ledger.getOrder(second).buyer, address(0));
        assertEq(token.balanceOf(address(ledger)), 0);

        _submitPayment(orderId, RECIPIENT, auth);
        vm.expectRevert(ReturnLedger.AlreadyPaid.selector);
        _submitPayment(orderId, RECIPIENT, auth);
        assertEq(token.balanceOf(address(ledger)), PRICE);
    }

    function test_authorizedPaymentFailureKeepsNonceUsableAndChecksExpiration() public {
        uint256 deadline = block.timestamp + 5 minutes;
        ReturnLedger.PaymentAuthorization memory auth = _signPayment(orderId, RECIPIENT, PRICE, deadline);
        vm.prank(signedBuyer);
        token.transfer(OTHER, PRICE * 2);

        vm.expectRevert();
        _submitPayment(orderId, RECIPIENT, auth);
        assertFalse(token.authorizationState(signedBuyer, ledger.authorizationNonce(orderId, RECIPIENT)));
        assertEq(ledger.getOrder(orderId).refundRecipient, address(0));

        token.mint(signedBuyer, PRICE);
        vm.warp(deadline);
        vm.expectRevert(MockUSD8.AuthorizationExpired.selector);
        _submitPayment(orderId, RECIPIENT, auth);
        assertFalse(token.authorizationState(signedBuyer, ledger.authorizationNonce(orderId, RECIPIENT)));

        _submitPayment(orderId, RECIPIENT, _signPayment(orderId, RECIPIENT, PRICE, deadline + 1));
        assertEq(token.balanceOf(address(ledger)), PRICE);
    }

    function test_claimSignatureBindsBuyerOrderClaimAmountRecipientDeadlineAndChain() public {
        vm.prank(MERCHANT);
        bytes32 second = ledger.createOrder("ORDER-02", PRICE, block.timestamp + 1 hours, RETURN_WINDOW);
        _pay(orderId, signedBuyer, RECIPIENT);
        _pay(second, signedBuyer, RECIPIENT);
        uint256 deadline = block.timestamp + 3 minutes;
        bytes memory signature = _signClaim(buyerFixture, orderId, CLAIM_A, 200_000, RECIPIENT, deadline);

        vm.startPrank(OTHER);
        vm.expectRevert(ReturnLedger.InvalidClaimSignature.selector);
        ledger.requestRefundWithSignature(second, CLAIM_A, 200_000, deadline, signature);
        vm.expectRevert(ReturnLedger.InvalidClaimSignature.selector);
        ledger.requestRefundWithSignature(orderId, CLAIM_B, 200_000, deadline, signature);
        vm.expectRevert(ReturnLedger.InvalidClaimSignature.selector);
        ledger.requestRefundWithSignature(orderId, CLAIM_A, 200_001, deadline, signature);
        vm.expectRevert(ReturnLedger.InvalidClaimSignature.selector);
        ledger.requestRefundWithSignature(orderId, CLAIM_A, 200_000, deadline + 1, signature);

        bytes memory wrongRecipient = _signClaim(buyerFixture, orderId, CLAIM_A, 200_000, OTHER, deadline);
        vm.expectRevert(ReturnLedger.InvalidClaimSignature.selector);
        ledger.requestRefundWithSignature(orderId, CLAIM_A, 200_000, deadline, wrongRecipient);
        bytes memory wrongSigner = _signClaim(0xB0B, orderId, CLAIM_A, 200_000, RECIPIENT, deadline);
        vm.expectRevert(ReturnLedger.InvalidClaimSignature.selector);
        ledger.requestRefundWithSignature(orderId, CLAIM_A, 200_000, deadline, wrongSigner);

        uint256 originalChain = block.chainid;
        vm.chainId(originalChain + 1);
        vm.expectRevert(ReturnLedger.InvalidClaimSignature.selector);
        ledger.requestRefundWithSignature(orderId, CLAIM_A, 200_000, deadline, signature);
        vm.chainId(originalChain);
        ledger.requestRefundWithSignature(orderId, CLAIM_A, 200_000, deadline, signature);
        vm.expectRevert(ReturnLedger.DuplicateClaim.selector);
        ledger.requestRefundWithSignature(orderId, CLAIM_A, 200_000, deadline, signature);
        vm.stopPrank();

        assertEq(ledger.getClaim(orderId, CLAIM_A).amount, 200_000);
        assertEq(ledger.getClaim(second, CLAIM_A).amount, 0);
        assertEq(ledger.getClaim(orderId, CLAIM_B).amount, 0);
    }

    function test_signedClaimCannotBeSubmittedAtSignatureOrReturnDeadline() public {
        _pay(orderId, signedBuyer, RECIPIENT);
        uint256 deadline = block.timestamp + 1 minutes;
        bytes memory signature = _signClaim(buyerFixture, orderId, CLAIM_A, 200_000, RECIPIENT, deadline);
        vm.warp(deadline);
        vm.expectRevert(ReturnLedger.ClaimSignatureExpired.selector);
        ledger.requestRefundWithSignature(orderId, CLAIM_A, 200_000, deadline, signature);

        uint256 close = ledger.getOrder(orderId).returnsUntil;
        signature = _signClaim(buyerFixture, orderId, CLAIM_A, 200_000, RECIPIENT, close + 1 minutes);
        vm.warp(close);
        vm.expectRevert(ReturnLedger.ReturnsClosed.selector);
        ledger.requestRefundWithSignature(orderId, CLAIM_A, 200_000, close + 1 minutes, signature);
        assertEq(ledger.getClaim(orderId, CLAIM_A).amount, 0);
    }

    function test_onlyBuyerCanRegisterClaimAndCannotChangeItOnRetry() public {
        _pay(orderId, BUYER, RECIPIENT);

        vm.prank(RECIPIENT);
        vm.expectRevert(ReturnLedger.NotBuyer.selector);
        ledger.requestRefund(orderId, CLAIM_A, 200_000);
        _request(orderId, CLAIM_A, 200_000);
        vm.startPrank(BUYER);
        vm.expectRevert(ReturnLedger.DuplicateClaim.selector);
        ledger.requestRefund(orderId, CLAIM_A, 100_000);
        vm.expectRevert(ReturnLedger.InvalidAmount.selector);
        ledger.requestRefund(orderId, CLAIM_B, PRICE + 1);
        vm.expectRevert(ReturnLedger.InvalidReference.selector);
        ledger.requestRefund(orderId, bytes32(0), 1);
        vm.stopPrank();

        assertEq(ledger.getClaim(orderId, CLAIM_A).amount, 200_000);
        assertFalse(ledger.getClaim(orderId, CLAIM_A).executed);
        assertEq(token.balanceOf(address(ledger)), PRICE);
    }

    function test_demoTwoRefundsWithBudgetDenialAndNetSettlement() public {
        _pay(orderId, BUYER, RECIPIENT);
        _request(orderId, CLAIM_A, 200_000);
        _request(orderId, CLAIM_B, 150_000);
        _grant(AGENT, 250_000, 300_000, block.timestamp + 5 minutes);

        vm.expectEmit(true, true, true, true, address(ledger));
        emit ReturnLedger.RefundExecuted(orderId, CLAIM_A, AGENT, RECIPIENT, 200_000, 200_000, 1);
        assertEq(uint256(_execute(CLAIM_A)), uint256(ReturnLedger.RefundDecision.Executed));
        _assertAuditedDenial(CLAIM_B, ReturnLedger.RefundDecision.DailyLimit);
        _assertAuditedDenial(CLAIM_A, ReturnLedger.RefundDecision.AlreadyRefunded);
        assertEq(token.balanceOf(RECIPIENT), 200_000);
        assertEq(token.balanceOf(BUYER), PRICE);
        assertEq(token.balanceOf(MERCHANT), 0);
        assertEq(ledger.getDailySpent(MERCHANT), 200_000);

        vm.expectEmit(true, true, true, true, address(ledger));
        emit ReturnLedger.RefundExecuted(orderId, CLAIM_B, MERCHANT, RECIPIENT, 150_000, 350_000, 0);
        vm.prank(MERCHANT);
        ledger.approveRefund(orderId, CLAIM_B);
        assertEq(ledger.getDailySpent(MERCHANT), 200_000);
        assertEq(ledger.getOrder(orderId).refunded, 350_000);
        assertEq(token.balanceOf(RECIPIENT), 350_000);
        assertEq(token.balanceOf(address(ledger)), 850_000);

        vm.prank(MERCHANT);
        ledger.revokeSession();
        vm.prank(AGENT);
        vm.expectRevert(ReturnLedger.InactiveSession.selector);
        ledger.executeRefund(orderId, CLAIM_A, 1);

        vm.warp(ledger.getOrder(orderId).returnsUntil);
        vm.expectEmit(true, true, false, true, address(ledger));
        emit ReturnLedger.Released(orderId, MERCHANT, 850_000);
        vm.prank(OTHER);
        ledger.release(orderId);
        assertTrue(ledger.getOrder(orderId).released);
        assertEq(token.balanceOf(MERCHANT), 850_000);
        assertEq(token.balanceOf(OTHER), 0);
        assertEq(token.balanceOf(address(ledger)), 0);
        vm.expectRevert(ReturnLedger.AlreadyReleased.selector);
        ledger.release(orderId);
    }

    function test_previewSharesExecutionPolicyWithoutMovingFundsAndListsClaims() public {
        _pay(orderId, BUYER, RECIPIENT);
        _request(orderId, CLAIM_A, 200_000);
        _request(orderId, CLAIM_B, 150_000);
        _grant(AGENT, 250_000, 300_000, block.timestamp + 5 minutes);

        (bytes32[] memory ids, uint256 total) = ledger.getClaimIds(orderId, 0);
        assertEq(total, 2);
        assertEq(ids.length, 2);
        assertEq(ids[0], CLAIM_A);
        assertEq(ids[1], CLAIM_B);
        (ids, total) = ledger.getClaimIds(orderId, type(uint256).max);
        assertEq(total, 2);
        assertEq(ids.length, 0);

        vm.prank(AGENT);
        assertEq(
            uint256(ledger.previewRefund(orderId, CLAIM_A, 1)), uint256(ReturnLedger.RefundDecision.Executed)
        );
        assertEq(ledger.getDailySpent(MERCHANT), 0);
        assertFalse(ledger.getClaim(orderId, CLAIM_A).executed);
        assertEq(token.balanceOf(address(ledger)), PRICE);

        _execute(CLAIM_A);
        vm.prank(AGENT);
        assertEq(
            uint256(ledger.previewRefund(orderId, CLAIM_A, 1)),
            uint256(ReturnLedger.RefundDecision.AlreadyRefunded)
        );
        vm.prank(AGENT);
        assertEq(
            uint256(ledger.previewRefund(orderId, CLAIM_B, 1)),
            uint256(ReturnLedger.RefundDecision.DailyLimit)
        );

        vm.prank(MERCHANT);
        ledger.revokeSession();
        vm.prank(AGENT);
        vm.expectRevert(ReturnLedger.InactiveSession.selector);
        ledger.previewRefund(orderId, CLAIM_B, 1);
    }

    function test_policyDeniesUnknownAndAbovePerClaimCapWithoutTransfer() public {
        _pay(orderId, BUYER, RECIPIENT);
        _request(orderId, CLAIM_A, 250_001);
        _grant(AGENT, 250_000, 300_000, block.timestamp + 5 minutes);

        _assertAuditedDenial(CLAIM_B, ReturnLedger.RefundDecision.UnknownClaim);
        _assertAuditedDenial(CLAIM_A, ReturnLedger.RefundDecision.PerClaimLimit);
        assertFalse(ledger.getClaim(orderId, CLAIM_A).executed);
        assertEq(ledger.getOrder(orderId).refunded, 0);
        assertEq(ledger.getDailySpent(MERCHANT), 0);
        assertEq(token.balanceOf(address(ledger)), PRICE);
        assertEq(token.balanceOf(RECIPIENT), 0);
    }

    function test_pendingClaimsCannotOvercommitEscrow() public {
        _pay(orderId, BUYER, RECIPIENT);
        _request(orderId, CLAIM_A, 800_000);
        _request(orderId, CLAIM_B, 800_000);
        _grant(AGENT, 900_000, PRICE, block.timestamp + 5 minutes);
        assertEq(uint256(_execute(CLAIM_A)), uint256(ReturnLedger.RefundDecision.Executed));
        _assertAuditedDenial(CLAIM_B, ReturnLedger.RefundDecision.InsufficientEscrow);

        vm.prank(MERCHANT);
        vm.expectRevert(
            abi.encodeWithSelector(
                ReturnLedger.RefundUnavailable.selector, ReturnLedger.RefundDecision.InsufficientEscrow
            )
        );
        ledger.approveRefund(orderId, CLAIM_B);
        assertFalse(ledger.getClaim(orderId, CLAIM_B).executed);
        assertEq(ledger.getOrder(orderId).refunded, 800_000);
        assertEq(ledger.getDailySpent(MERCHANT), 800_000);
        assertEq(token.balanceOf(address(ledger)), 400_000);
    }

    function test_policyIsControlledByEachMerchantAndOnlyShopCanManuallyApprove() public {
        _pay(orderId, BUYER, RECIPIENT);
        _request(orderId, CLAIM_A, 200_000);
        _grant(AGENT, 250_000, 300_000, block.timestamp + 5 minutes);
        vm.startPrank(OTHER);
        vm.expectRevert(ReturnLedger.InactiveSession.selector);
        ledger.revokeSession();
        ledger.grantSession(OTHER_AGENT, 1, 1, block.timestamp + 5 minutes);
        ledger.revokeSession();
        vm.expectRevert(ReturnLedger.NotMerchant.selector);
        ledger.approveRefund(orderId, CLAIM_A);
        vm.expectRevert(ReturnLedger.WrongSessionKey.selector);
        ledger.executeRefund(orderId, CLAIM_A, 1);
        vm.stopPrank();

        assertEq(ledger.getSession(MERCHANT).key, AGENT);
        assertFalse(ledger.getSession(MERCHANT).revoked);
        assertTrue(ledger.getSession(OTHER).revoked);
        assertFalse(ledger.getClaim(orderId, CLAIM_A).executed);
    }

    function test_invalidPoliciesAndOrderSpecificRoleConflictsAreRejected() public {
        uint256 expiresAt = block.timestamp + 1 days;
        vm.startPrank(MERCHANT);
        vm.expectRevert(ReturnLedger.InvalidSessionKey.selector);
        ledger.grantSession(MERCHANT, 1, 1, expiresAt);
        vm.expectRevert(ReturnLedger.InvalidSessionKey.selector);
        ledger.grantSession(address(0), 1, 1, expiresAt);
        vm.expectRevert(ReturnLedger.InvalidSessionKey.selector);
        ledger.grantSession(address(ledger), 1, 1, expiresAt);
        vm.expectRevert(ReturnLedger.InvalidSessionExpiry.selector);
        ledger.grantSession(AGENT, 1, 1, block.timestamp);
        vm.expectRevert(ReturnLedger.InvalidSessionCaps.selector);
        ledger.grantSession(AGENT, 0, 1, expiresAt);
        vm.expectRevert(ReturnLedger.InvalidSessionCaps.selector);
        ledger.grantSession(AGENT, 2, 1, expiresAt);
        vm.stopPrank();
        assertEq(ledger.getSession(MERCHANT).epoch, 0);

        _grant(BUYER, 1, 1, expiresAt);
        vm.prank(BUYER);
        vm.expectRevert(ReturnLedger.NotPaid.selector);
        ledger.executeRefund(orderId, CLAIM_A, 1);
        _pay(orderId, BUYER, RECIPIENT);
        _request(orderId, CLAIM_A, 1);
        vm.prank(BUYER);
        vm.expectRevert(ReturnLedger.InvalidSessionKey.selector);
        ledger.executeRefund(orderId, CLAIM_A, 1);

        _grant(RECIPIENT, 1, 1, expiresAt);
        vm.prank(RECIPIENT);
        vm.expectRevert(ReturnLedger.InvalidSessionKey.selector);
        ledger.executeRefund(orderId, CLAIM_A, 2);
        assertEq(ledger.getDailySpent(MERCHANT), 0);
    }

    function test_singlePolicySharesDailyBudgetAcrossOrdersAndOneRevocationStopsBoth() public {
        vm.prank(MERCHANT);
        bytes32 second = ledger.createOrder("ORDER-02", PRICE, block.timestamp + 1 hours, RETURN_WINDOW);
        _grant(AGENT, 250_000, 300_000, block.timestamp + 1 days);
        _pay(orderId, BUYER, RECIPIENT);
        _pay(second, BUYER, RECIPIENT);
        _request(orderId, CLAIM_A, 200_000);
        _request(second, CLAIM_A, 150_000);

        assertEq(uint256(_execute(CLAIM_A)), uint256(ReturnLedger.RefundDecision.Executed));
        vm.prank(AGENT);
        assertEq(
            uint256(ledger.executeRefund(second, CLAIM_A, 1)), uint256(ReturnLedger.RefundDecision.DailyLimit)
        );
        assertEq(ledger.getDailySpent(MERCHANT), 200_000);
        assertEq(ledger.getOrder(second).refunded, 0);

        vm.expectEmit(true, true, true, true, address(ledger));
        emit ReturnLedger.SessionRevoked(MERCHANT, AGENT, 1);
        vm.prank(MERCHANT);
        ledger.revokeSession();
        vm.startPrank(AGENT);
        vm.expectRevert(ReturnLedger.InactiveSession.selector);
        ledger.executeRefund(orderId, CLAIM_A, 1);
        vm.expectRevert(ReturnLedger.InactiveSession.selector);
        ledger.executeRefund(second, CLAIM_A, 1);
        vm.stopPrank();
    }

    function test_regrantRetainsDailySpendAndBudgetResetsAtUtcMidnight() public {
        vm.warp(11 days - 2);
        _pay(orderId, BUYER, RECIPIENT);
        _request(orderId, CLAIM_A, 200_000);
        _request(orderId, CLAIM_B, 150_000);
        _grant(AGENT, 250_000, 300_000, block.timestamp + 1 days);
        assertEq(uint256(_execute(CLAIM_A)), uint256(ReturnLedger.RefundDecision.Executed));

        vm.prank(MERCHANT);
        ledger.revokeSession();
        _grant(OTHER_AGENT, 150_000, 150_000, block.timestamp + 1 days);
        assertEq(ledger.getDailySpent(MERCHANT), 200_000);
        vm.warp(11 days - 1);
        vm.prank(OTHER_AGENT);
        assertEq(
            uint256(ledger.executeRefund(orderId, CLAIM_B, 2)),
            uint256(ReturnLedger.RefundDecision.DailyLimit)
        );

        vm.warp(11 days);
        assertEq(ledger.getDailySpent(MERCHANT), 0);
        vm.prank(OTHER_AGENT);
        assertEq(
            uint256(ledger.executeRefund(orderId, CLAIM_B, 2)), uint256(ReturnLedger.RefundDecision.Executed)
        );
        assertEq(ledger.getDailySpent(MERCHANT), 150_000);
        assertEq(ledger.getOrder(orderId).refunded, 350_000);
    }

    function test_regrantSameKeyRejectsQueuedCallsFromPreviousEpoch() public {
        _pay(orderId, BUYER, RECIPIENT);
        _request(orderId, CLAIM_A, 200_000);
        _grant(AGENT, PRICE, PRICE, block.timestamp + 5 minutes);
        vm.prank(MERCHANT);
        ledger.revokeSession();
        _grant(AGENT, PRICE, PRICE, block.timestamp + 6 minutes);
        assertEq(ledger.getSession(MERCHANT).epoch, 2);

        vm.startPrank(AGENT);
        vm.expectRevert(ReturnLedger.WrongSessionEpoch.selector);
        ledger.executeRefund(orderId, CLAIM_A, 1);
        assertEq(
            uint256(ledger.executeRefund(orderId, CLAIM_A, 2)), uint256(ReturnLedger.RefundDecision.Executed)
        );
        vm.stopPrank();
        assertEq(ledger.getDailySpent(MERCHANT), 200_000);
        assertEq(token.balanceOf(RECIPIENT), 200_000);
    }

    function test_rotatingKeyInvalidatesPriorKey() public {
        _pay(orderId, BUYER, RECIPIENT);
        _request(orderId, CLAIM_A, 200_000);
        _grant(AGENT, PRICE, PRICE, block.timestamp + 5 minutes);
        _grant(OTHER_AGENT, PRICE, PRICE, block.timestamp + 5 minutes);
        vm.prank(AGENT);
        vm.expectRevert(ReturnLedger.WrongSessionKey.selector);
        ledger.executeRefund(orderId, CLAIM_A, 1);

        vm.prank(OTHER_AGENT);
        assertEq(
            uint256(ledger.executeRefund(orderId, CLAIM_A, 2)), uint256(ReturnLedger.RefundDecision.Executed)
        );
        assertEq(token.balanceOf(RECIPIENT), 200_000);
    }

    function test_sessionExpiresAtItsBoundaryWhileMerchantCanStillApprove() public {
        _pay(orderId, BUYER, RECIPIENT);
        _request(orderId, CLAIM_A, 1);
        uint256 expiresAt = block.timestamp + 1 minutes;
        _grant(AGENT, 1, 1, expiresAt);

        vm.warp(expiresAt);
        vm.prank(AGENT);
        vm.expectRevert(ReturnLedger.InactiveSession.selector);
        ledger.executeRefund(orderId, CLAIM_A, 1);
        vm.prank(MERCHANT);
        ledger.approveRefund(orderId, CLAIM_A);
        assertEq(ledger.getDailySpent(MERCHANT), 0);
        assertEq(token.balanceOf(RECIPIENT), 1);
    }

    function test_returnDeadlineAllowsReleaseEvenWithOpenClaim() public {
        _pay(orderId, BUYER, RECIPIENT);
        _request(orderId, CLAIM_A, 200_000);
        uint256 returnsUntil = ledger.getOrder(orderId).returnsUntil;
        _grant(AGENT, PRICE, PRICE, returnsUntil + 1);

        vm.warp(returnsUntil - 1);
        vm.expectRevert(ReturnLedger.ReturnsOpen.selector);
        ledger.release(orderId);
        vm.warp(returnsUntil);
        vm.prank(BUYER);
        vm.expectRevert(ReturnLedger.ReturnsClosed.selector);
        ledger.requestRefund(orderId, CLAIM_B, 1);
        vm.prank(MERCHANT);
        vm.expectRevert(ReturnLedger.ReturnsClosed.selector);
        ledger.approveRefund(orderId, CLAIM_A);
        vm.prank(AGENT);
        vm.expectRevert(ReturnLedger.ReturnsClosed.selector);
        ledger.executeRefund(orderId, CLAIM_A, 1);
        ledger.release(orderId);
        assertEq(token.balanceOf(MERCHANT), PRICE);
        assertFalse(ledger.getClaim(orderId, CLAIM_A).executed);
    }

    function test_unpaidAndFullyRefundedSettlement() public {
        vm.expectRevert(ReturnLedger.NotPaid.selector);
        ledger.release(orderId);
        _pay(orderId, BUYER, RECIPIENT);
        _request(orderId, CLAIM_A, PRICE);
        vm.prank(MERCHANT);
        ledger.approveRefund(orderId, CLAIM_A);

        vm.warp(ledger.getOrder(orderId).returnsUntil);
        vm.recordLogs();
        ledger.release(orderId);
        Vm.Log[] memory entries = vm.getRecordedLogs();
        assertEq(entries.length, 1);
        assertEq(entries[0].emitter, address(ledger));
        assertEq(entries[0].topics[0], ReturnLedger.Released.selector);
        assertEq(abi.decode(entries[0].data, (uint256)), 0);
        assertTrue(ledger.getOrder(orderId).released);
        assertEq(token.balanceOf(RECIPIENT), PRICE);
        assertEq(token.balanceOf(address(ledger)), 0);
    }

    function test_sessionAndEscrowAreIsolatedByMerchantOrder() public {
        vm.prank(OTHER);
        bytes32 otherOrder = ledger.createOrder(ORDER_REF, PRICE, block.timestamp + 1 hours, RETURN_WINDOW);
        assertNotEq(orderId, otherOrder);
        assertEq(otherOrder, ledger.orderIdFor(OTHER, ORDER_REF));

        _pay(orderId, BUYER, RECIPIENT);
        _pay(otherOrder, BUYER, OTHER);
        _request(orderId, CLAIM_A, 100_000);
        _request(otherOrder, CLAIM_A, 100_000);
        _grant(AGENT, PRICE, PRICE, block.timestamp + 5 minutes);
        vm.prank(OTHER);
        ledger.grantSession(OTHER_AGENT, PRICE, PRICE, block.timestamp + 5 minutes);

        vm.prank(AGENT);
        vm.expectRevert(ReturnLedger.WrongSessionKey.selector);
        ledger.executeRefund(otherOrder, CLAIM_A, 1);
        assertEq(uint256(_execute(CLAIM_A)), uint256(ReturnLedger.RefundDecision.Executed));
        assertFalse(ledger.getClaim(otherOrder, CLAIM_A).executed);
        assertEq(ledger.getDailySpent(OTHER), 0);
        vm.warp(ledger.getOrder(orderId).returnsUntil);
        ledger.release(orderId);
        assertEq(token.balanceOf(MERCHANT), PRICE - 100_000);
        assertEq(token.balanceOf(OTHER), 0);
        assertEq(token.balanceOf(address(ledger)), PRICE);
        ledger.release(otherOrder);
        assertEq(token.balanceOf(OTHER), PRICE);
        assertEq(token.balanceOf(address(ledger)), 0);
    }

    function test_refundRollsBackClaimAndDailyLimitWhenTokenFailsAndAllowsRetry() public {
        _pay(orderId, BUYER, RECIPIENT);
        _request(orderId, CLAIM_A, 200_000);
        _grant(AGENT, 200_000, 200_000, block.timestamp + 5 minutes);
        _mockFalseTransfer(RECIPIENT, 200_000);

        vm.prank(AGENT);
        vm.expectRevert(abi.encodeWithSelector(SafeERC20.SafeERC20FailedOperation.selector, address(token)));
        ledger.executeRefund(orderId, CLAIM_A, 1);
        assertFalse(ledger.getClaim(orderId, CLAIM_A).executed);
        assertEq(ledger.getDailySpent(MERCHANT), 0);
        assertEq(ledger.getOrder(orderId).refunded, 0);
        assertEq(token.balanceOf(RECIPIENT), 0);
        assertEq(token.balanceOf(address(ledger)), PRICE);

        vm.clearMockedCalls();
        assertEq(uint256(_execute(CLAIM_A)), uint256(ReturnLedger.RefundDecision.Executed));
        _assertAuditedDenial(CLAIM_A, ReturnLedger.RefundDecision.AlreadyRefunded);
        assertEq(ledger.getDailySpent(MERCHANT), 200_000);
        assertEq(token.balanceOf(RECIPIENT), 200_000);
    }

    function test_releaseRollsBackOnTokenFailureAndCanBeRetriedByAnyone() public {
        _pay(orderId, BUYER, RECIPIENT);
        vm.warp(ledger.getOrder(orderId).returnsUntil);
        _mockFalseTransfer(MERCHANT, PRICE);

        vm.expectRevert(abi.encodeWithSelector(SafeERC20.SafeERC20FailedOperation.selector, address(token)));
        ledger.release(orderId);
        assertFalse(ledger.getOrder(orderId).released);
        assertEq(token.balanceOf(MERCHANT), 0);
        assertEq(token.balanceOf(address(ledger)), PRICE);

        vm.clearMockedCalls();
        vm.prank(OTHER);
        ledger.release(orderId);
        assertTrue(ledger.getOrder(orderId).released);
        assertEq(token.balanceOf(MERCHANT), PRICE);
        assertEq(token.balanceOf(address(ledger)), 0);
    }

    function testFuzz_refundsAndNetReleaseConserveOriginalPayment(uint256 first, uint256 second) public {
        first = bound(first, 1, PRICE - 1);
        second = bound(second, 1, PRICE - first);
        uint256 total = first + second;
        _pay(orderId, BUYER, RECIPIENT);
        _request(orderId, CLAIM_A, first);
        _request(orderId, CLAIM_B, second);
        _grant(AGENT, first > second ? first : second, total, block.timestamp + 5 minutes);
        assertEq(uint256(_execute(CLAIM_A)), uint256(ReturnLedger.RefundDecision.Executed));
        assertEq(uint256(_execute(CLAIM_B)), uint256(ReturnLedger.RefundDecision.Executed));
        _assertAuditedDenial(CLAIM_B, ReturnLedger.RefundDecision.AlreadyRefunded);
        assertEq(ledger.getDailySpent(MERCHANT), total);
        assertEq(ledger.getOrder(orderId).refunded, total);
        assertEq(token.balanceOf(address(ledger)), PRICE - total);

        vm.warp(ledger.getOrder(orderId).returnsUntil);
        ledger.release(orderId);
        assertEq(token.balanceOf(address(ledger)), 0);
        assertEq(token.balanceOf(RECIPIENT), total);
        assertEq(token.balanceOf(MERCHANT), PRICE - total);
    }

    function _signPayment(bytes32 id, address recipient, uint256 amount, uint256 deadline)
        private
        view
        returns (ReturnLedger.PaymentAuthorization memory auth)
    {
        Signing.Auth memory message = Signing.Auth({
            from: signedBuyer,
            to: address(ledger),
            value: amount,
            validAfter: 0,
            validBefore: deadline,
            nonce: ledger.authorizationNonce(id, recipient)
        });
        auth.validBefore = deadline;
        (auth.v, auth.r, auth.s) = Signing.signReceive(vm, buyerFixture, token.DOMAIN_SEPARATOR(), message);
    }

    function _submitPayment(bytes32 id, address recipient, ReturnLedger.PaymentAuthorization memory auth)
        private
    {
        vm.prank(OTHER);
        ledger.payWithAuthorization(id, signedBuyer, recipient, auth);
    }

    function _signClaim(
        uint256 fixture,
        bytes32 id,
        bytes32 claim,
        uint256 amount,
        address recipient,
        uint256 deadline
    ) private view returns (bytes memory) {
        bytes32 domain = keccak256(
            abi.encode(
                DOMAIN_TYPEHASH, keccak256("Return Ledger"), keccak256("3"), block.chainid, address(ledger)
            )
        );
        bytes32 claimHash = keccak256(abi.encode(CLAIM_TYPEHASH, id, claim, amount, recipient, deadline));
        (uint8 v, bytes32 r, bytes32 s) =
            vm.sign(fixture, keccak256(abi.encodePacked("\x19\x01", domain, claimHash)));
        return abi.encodePacked(r, s, v);
    }

    function _pay(bytes32 id, address payer, address recipient) private {
        vm.startPrank(payer);
        token.approve(address(ledger), PRICE);
        ledger.pay(id, recipient);
        vm.stopPrank();
    }

    function _request(bytes32 id, bytes32 claimId, uint256 amount) private {
        vm.prank(BUYER);
        ledger.requestRefund(id, claimId, amount);
    }

    function _grant(address key, uint256 perClaimCap, uint256 dailyCap, uint256 expiresAt) private {
        vm.prank(MERCHANT);
        ledger.grantSession(key, perClaimCap, dailyCap, expiresAt);
    }

    function _execute(bytes32 claimId) private returns (ReturnLedger.RefundDecision) {
        vm.prank(AGENT);
        return ledger.executeRefund(orderId, claimId, 1);
    }

    function _assertAuditedDenial(bytes32 claimId, ReturnLedger.RefundDecision reason) private {
        vm.recordLogs();
        ReturnLedger.RefundDecision decision = _execute(claimId);
        Vm.Log[] memory entries = vm.getRecordedLogs();
        assertEq(uint256(decision), uint256(reason));
        assertEq(entries.length, 1);
        assertEq(entries[0].emitter, address(ledger));
        assertEq(entries[0].topics[0], ReturnLedger.RefundRejected.selector);
        assertEq(entries[0].topics[1], orderId);
        assertEq(entries[0].topics[2], claimId);
        assertEq(entries[0].topics[3], bytes32(uint256(uint160(AGENT))));
        assertEq(entries[0].data, abi.encode(1, reason));
    }

    function _mockFalseTransfer(address to, uint256 amount) private {
        vm.mockCall(address(token), abi.encodeCall(IERC20.transfer, (to, amount)), abi.encode(false));
    }
}
