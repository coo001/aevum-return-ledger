// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {IERC3009} from "./Checkout.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @notice Holds exact-amount tUSD8 payments during an order's return window.
/// @dev Use a trusted, non-rebasing ERC-20 with no transfer fees. The Aevum UI pins tUSD8.
contract ReturnLedger is EIP712, ReentrancyGuard {
    using SafeERC20 for IERC20;

    struct Order {
        address merchant;
        address buyer;
        address refundRecipient;
        uint256 amount;
        uint256 payBefore;
        uint256 returnWindow;
        uint256 returnsUntil;
        uint256 refunded;
        bool released;
    }

    struct Claim {
        uint256 amount;
        bool executed;
    }

    struct Session {
        address key;
        uint256 epoch;
        uint256 expiresAt;
        uint256 perClaimCap;
        uint256 dailyCap;
        bool revoked;
    }

    struct PaymentAuthorization {
        uint256 validAfter;
        uint256 validBefore;
        uint8 v;
        bytes32 r;
        bytes32 s;
    }

    struct DailyUsage {
        uint256 day;
        uint256 spent;
    }

    enum RefundDecision {
        Executed,
        UnknownClaim,
        AlreadyRefunded,
        InsufficientEscrow,
        PerClaimLimit,
        DailyLimit
    }

    uint256 public constant MAX_RETURN_WINDOW = 30 days;
    bytes32 private constant REFUND_CLAIM_TYPEHASH = keccak256(
        "RefundClaim(bytes32 orderId,bytes32 claimId,uint256 amount,address refundRecipient,uint256 validBefore)"
    );

    IERC20 public immutable token;

    mapping(bytes32 orderId => Order) private _orders;
    mapping(bytes32 orderId => mapping(bytes32 claimId => Claim)) private _claims;
    mapping(bytes32 orderId => bytes32[]) private _claimIds;
    mapping(address merchant => Session) private _sessions;
    mapping(address merchant => DailyUsage) private _dailyUsage;

    event OrderCreated(
        bytes32 indexed orderId,
        address indexed merchant,
        uint256 amount,
        uint256 payBefore,
        uint256 returnWindow
    );
    event Paid(
        bytes32 indexed orderId,
        address indexed buyer,
        address indexed refundRecipient,
        uint256 amount,
        uint256 returnsUntil
    );
    event RefundRequested(
        bytes32 indexed orderId, bytes32 indexed claimId, address indexed buyer, uint256 amount
    );
    event SessionGranted(
        address indexed merchant,
        address indexed key,
        uint256 indexed epoch,
        uint256 perClaimCap,
        uint256 dailyCap,
        uint256 expiresAt
    );
    event SessionRevoked(address indexed merchant, address indexed key, uint256 indexed epoch);
    event RefundExecuted(
        bytes32 indexed orderId,
        bytes32 indexed claimId,
        address indexed actor,
        address recipient,
        uint256 amount,
        uint256 refundedTotal,
        uint256 sessionEpoch
    );
    event RefundRejected(
        bytes32 indexed orderId,
        bytes32 indexed claimId,
        address indexed key,
        uint256 sessionEpoch,
        RefundDecision reason
    );
    event Released(bytes32 indexed orderId, address indexed merchant, uint256 amount);

    error InvalidToken();
    error InvalidReference();
    error InvalidAmount();
    error InvalidPayDeadline();
    error InvalidReturnWindow();
    error UnknownOrder();
    error DuplicateOrder();
    error AlreadyPaid();
    error NotPaid();
    error PaymentExpired();
    error InvalidRecipient();
    error InvalidBuyer();
    error InvalidDeposit();
    error ClaimSignatureExpired();
    error InvalidClaimSignature();
    error NotBuyer();
    error NotMerchant();
    error ReturnsClosed();
    error ReturnsOpen();
    error DuplicateClaim();
    error InvalidSessionKey();
    error InvalidSessionExpiry();
    error InvalidSessionCaps();
    error WrongSessionKey();
    error WrongSessionEpoch();
    error InactiveSession();
    error RefundUnavailable(RefundDecision reason);
    error AlreadyReleased();

    constructor(IERC20 token_) EIP712("Return Ledger", "3") {
        if (address(token_).code.length == 0) revert InvalidToken();
        token = token_;
    }

    function orderIdFor(address merchant, bytes32 orderRef) public pure returns (bytes32) {
        return keccak256(abi.encode(merchant, orderRef));
    }

    function createOrder(bytes32 orderRef, uint256 amount, uint256 payBefore, uint256 returnWindow)
        external
        returns (bytes32 orderId)
    {
        if (orderRef == bytes32(0)) revert InvalidReference();
        if (amount == 0) revert InvalidAmount();
        if (payBefore <= block.timestamp) revert InvalidPayDeadline();
        if (returnWindow == 0 || returnWindow > MAX_RETURN_WINDOW) revert InvalidReturnWindow();

        orderId = orderIdFor(msg.sender, orderRef);
        Order storage order = _orders[orderId];
        if (order.merchant != address(0)) revert DuplicateOrder();
        order.merchant = msg.sender;
        order.amount = amount;
        order.payBefore = payBefore;
        order.returnWindow = returnWindow;
        emit OrderCreated(orderId, msg.sender, amount, payBefore, returnWindow);
    }

    function pay(bytes32 orderId, address refundRecipient) external nonReentrant {
        Order storage order = _recordPayment(orderId, msg.sender, refundRecipient);
        token.safeTransferFrom(msg.sender, address(this), order.amount);
        emit Paid(orderId, msg.sender, refundRecipient, order.amount, order.returnsUntil);
    }

    /// @notice Provides the nonce for the tUSD8 ReceiveWithAuthorization typed message.
    function authorizationNonce(bytes32 orderId, address refundRecipient) public view returns (bytes32) {
        return keccak256(abi.encode(block.chainid, address(this), orderId, refundRecipient));
    }

    /// @notice Accepts the buyer's token authorization. The caller pays network gas.
    function payWithAuthorization(
        bytes32 orderId,
        address buyer,
        address refundRecipient,
        PaymentAuthorization calldata authorization
    ) external nonReentrant {
        Order storage order = _recordPayment(orderId, buyer, refundRecipient);
        uint256 balanceBefore = token.balanceOf(address(this));
        IERC3009(address(token))
            .receiveWithAuthorization(
                buyer,
                address(this),
                order.amount,
                authorization.validAfter,
                authorization.validBefore,
                authorizationNonce(orderId, refundRecipient),
                authorization.v,
                authorization.r,
                authorization.s
            );
        if (token.balanceOf(address(this)) != balanceBefore + order.amount) revert InvalidDeposit();
        emit Paid(orderId, buyer, refundRecipient, order.amount, order.returnsUntil);
    }

    function requestRefund(bytes32 orderId, bytes32 claimId, uint256 amount) external {
        Order storage order = _order(orderId);
        if (msg.sender != order.buyer) revert NotBuyer();
        _requireOpenReturns(order);
        _recordClaim(orderId, order, claimId, amount);
    }

    /// @notice Registers a buyer-signed claim. Anyone can submit it before the signed deadline.
    function requestRefundWithSignature(
        bytes32 orderId,
        bytes32 claimId,
        uint256 amount,
        uint256 validBefore,
        bytes calldata signature
    ) external {
        Order storage order = _order(orderId);
        _requireOpenReturns(order);
        if (block.timestamp >= validBefore) revert ClaimSignatureExpired();
        bytes32 digest = _hashTypedDataV4(
            keccak256(
                abi.encode(
                    REFUND_CLAIM_TYPEHASH, orderId, claimId, amount, order.refundRecipient, validBefore
                )
            )
        );
        (address signer, ECDSA.RecoverError err,) = ECDSA.tryRecover(digest, signature);
        if (err != ECDSA.RecoverError.NoError || signer != order.buyer) revert InvalidClaimSignature();
        _recordClaim(orderId, order, claimId, amount);
    }

    /// @notice Replaces the caller's merchant policy on all orders, retaining the current day's usage.
    function grantSession(address key, uint256 perClaimCap, uint256 dailyCap, uint256 expiresAt) external {
        if (key == address(0) || key == address(this) || key == msg.sender) revert InvalidSessionKey();
        if (expiresAt <= block.timestamp) revert InvalidSessionExpiry();
        if (perClaimCap == 0 || perClaimCap > dailyCap) revert InvalidSessionCaps();

        uint256 epoch = _sessions[msg.sender].epoch + 1;
        _sessions[msg.sender] = Session(key, epoch, expiresAt, perClaimCap, dailyCap, false);
        emit SessionGranted(msg.sender, key, epoch, perClaimCap, dailyCap, expiresAt);
    }

    function revokeSession() external {
        Session storage session = _sessions[msg.sender];
        if (session.key == address(0) || session.revoked) revert InactiveSession();
        session.revoked = true;
        emit SessionRevoked(msg.sender, session.key, session.epoch);
    }

    /// @notice Policy denials from an active session are auditable and do not move funds.
    /// @dev Authorization and token failures revert. Check the decision event even if the transaction succeeded.
    function executeRefund(bytes32 orderId, bytes32 claimId, uint256 sessionEpoch)
        external
        nonReentrant
        returns (RefundDecision decision)
    {
        Order storage order = _order(orderId);
        Claim storage claim = _claims[orderId][claimId];
        uint256 spent;
        (decision, spent) = _sessionDecision(order, claim, sessionEpoch);
        if (decision != RefundDecision.Executed) {
            emit RefundRejected(orderId, claimId, msg.sender, sessionEpoch, decision);
            return decision;
        }

        _dailyUsage[order.merchant] = DailyUsage(block.timestamp / 1 days, spent + claim.amount);
        _refund(orderId, claimId, order, claim, sessionEpoch);
    }

    /// @notice Reads the current policy decision. Use the published session key as the eth_call sender.
    /// @dev Shares authorization and budget checks with executeRefund. Does not call the token.
    function previewRefund(bytes32 orderId, bytes32 claimId, uint256 sessionEpoch)
        external
        view
        returns (RefundDecision decision)
    {
        (decision,) = _sessionDecision(_order(orderId), _claims[orderId][claimId], sessionEpoch);
    }

    function approveRefund(bytes32 orderId, bytes32 claimId) external nonReentrant {
        Order storage order = _order(orderId);
        _requireMerchant(order);
        _requireOpenReturns(order);

        Claim storage claim = _claims[orderId][claimId];
        RefundDecision decision = _refundDecision(order, claim);
        if (decision != RefundDecision.Executed) revert RefundUnavailable(decision);
        _refund(orderId, claimId, order, claim, 0);
    }

    function release(bytes32 orderId) external nonReentrant {
        Order storage order = _order(orderId);
        if (order.buyer == address(0)) revert NotPaid();
        if (block.timestamp < order.returnsUntil) revert ReturnsOpen();
        if (order.released) revert AlreadyReleased();

        order.released = true;
        uint256 net = _remaining(order);
        if (net != 0) token.safeTransfer(order.merchant, net);
        emit Released(orderId, order.merchant, net);
    }

    function getOrder(bytes32 orderId) external view returns (Order memory) {
        return _orders[orderId];
    }

    function getClaim(bytes32 orderId, bytes32 claimId) external view returns (Claim memory) {
        return _claims[orderId][claimId];
    }

    /// @notice Lists up to 20 claim IDs in registration order.
    function getClaimIds(bytes32 orderId, uint256 offset)
        external
        view
        returns (bytes32[] memory ids, uint256 total)
    {
        bytes32[] storage all = _claimIds[orderId];
        total = all.length;
        uint256 count = offset < total ? total - offset : 0;
        if (count > 20) count = 20;
        ids = new bytes32[](count);
        for (uint256 i; i < count; ++i) ids[i] = all[offset + i];
    }

    function getSession(address merchant) external view returns (Session memory) {
        return _sessions[merchant];
    }

    function getDailySpent(address merchant) public view returns (uint256) {
        DailyUsage storage usage = _dailyUsage[merchant];
        return usage.day == block.timestamp / 1 days ? usage.spent : 0;
    }

    function _recordPayment(bytes32 orderId, address buyer, address refundRecipient)
        private
        returns (Order storage order)
    {
        order = _order(orderId);
        if (order.buyer != address(0)) revert AlreadyPaid();
        if (block.timestamp >= order.payBefore) revert PaymentExpired();
        if (buyer == address(0)) revert InvalidBuyer();
        if (refundRecipient == address(0) || refundRecipient == address(this)) revert InvalidRecipient();

        order.buyer = buyer;
        order.refundRecipient = refundRecipient;
        order.returnsUntil = block.timestamp + order.returnWindow;
    }

    function _recordClaim(bytes32 orderId, Order storage order, bytes32 claimId, uint256 amount) private {
        if (claimId == bytes32(0)) revert InvalidReference();
        Claim storage claim = _claims[orderId][claimId];
        if (claim.amount != 0) revert DuplicateClaim();
        if (amount == 0 || amount > _remaining(order)) revert InvalidAmount();

        claim.amount = amount;
        _claimIds[orderId].push(claimId);
        emit RefundRequested(orderId, claimId, order.buyer, amount);
    }

    function _order(bytes32 orderId) private view returns (Order storage order) {
        order = _orders[orderId];
        if (order.merchant == address(0)) revert UnknownOrder();
    }

    function _requireMerchant(Order storage order) private view {
        if (msg.sender != order.merchant) revert NotMerchant();
    }

    function _requireOpenReturns(Order storage order) private view {
        if (order.buyer == address(0)) revert NotPaid();
        if (block.timestamp >= order.returnsUntil) revert ReturnsClosed();
    }

    function _remaining(Order storage order) private view returns (uint256) {
        return order.amount - order.refunded;
    }

    function _refundDecision(Order storage order, Claim storage claim) private view returns (RefundDecision) {
        if (claim.amount == 0) return RefundDecision.UnknownClaim;
        if (claim.executed) return RefundDecision.AlreadyRefunded;
        if (claim.amount > _remaining(order)) return RefundDecision.InsufficientEscrow;
        return RefundDecision.Executed;
    }

    function _sessionDecision(Order storage order, Claim storage claim, uint256 sessionEpoch)
        private
        view
        returns (RefundDecision decision, uint256 spent)
    {
        Session storage session = _sessions[order.merchant];
        if (msg.sender != session.key) revert WrongSessionKey();
        if (sessionEpoch != session.epoch) revert WrongSessionEpoch();
        if (session.revoked || block.timestamp >= session.expiresAt) revert InactiveSession();
        _requireOpenReturns(order);
        if (msg.sender == order.buyer || msg.sender == order.refundRecipient) revert InvalidSessionKey();

        spent = getDailySpent(order.merchant);
        decision = _refundDecision(order, claim);
        if (decision != RefundDecision.Executed) return (decision, spent);
        if (claim.amount > session.perClaimCap) return (RefundDecision.PerClaimLimit, spent);
        if (spent >= session.dailyCap || claim.amount > session.dailyCap - spent) {
            return (RefundDecision.DailyLimit, spent);
        }
    }

    function _refund(
        bytes32 orderId,
        bytes32 claimId,
        Order storage order,
        Claim storage claim,
        uint256 sessionEpoch
    ) private {
        claim.executed = true;
        order.refunded += claim.amount;
        token.safeTransfer(order.refundRecipient, claim.amount);
        emit RefundExecuted(
            orderId, claimId, msg.sender, order.refundRecipient, claim.amount, order.refunded, sessionEpoch
        );
    }
}
