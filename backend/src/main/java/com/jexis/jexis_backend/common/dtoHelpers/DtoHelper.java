package com.jexis.jexis_backend.common.dtoHelpers;

import static com.jexis.jexis_backend.admin.AdminAuthorization.usingGlobalAccess;
import static com.jexis.jexis_backend.admin.AdminAuthorization.restrictedDirectory;

import com.jexis.jexis_backend.plan.application.dto.PlanResponseDto;
import com.jexis.jexis_backend.plan.domain.entities.Plan;
import com.jexis.jexis_backend.plan.domain.enums.PlanStatus;
import com.jexis.jexis_backend.subscription.application.dto.SubscriptionResponseDto;
import com.jexis.jexis_backend.subscription.application.dto.SubscriptionAdminResponseDto;
import com.jexis.jexis_backend.subscription.domain.entities.Subscription;
import com.jexis.jexis_backend.user.application.dto.PaymentMethodResponseDto;
import com.jexis.jexis_backend.user.application.useCases.GetPaymentMethodUseCase;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import com.jexis.jexis_backend.account.application.dto.AccountAdminResponseDto;
import com.jexis.jexis_backend.account.application.dto.AccountResponseDto;
import com.jexis.jexis_backend.account.domain.entities.Account;
import com.jexis.jexis_backend.authorization.application.dto.AuthorizationAdminResponseDto;
import com.jexis.jexis_backend.authorization.application.dto.AuthorizationResponseDto;
import com.jexis.jexis_backend.authorization.domain.entities.Authorization;
import com.jexis.jexis_backend.card.application.dto.CardAdminResponseDto;
import com.jexis.jexis_backend.card.application.dto.CardResponseDto;
import com.jexis.jexis_backend.card.domain.entities.Card;
import com.jexis.jexis_backend.cardholder.application.dto.CardHolderAdminResponseDto;
import com.jexis.jexis_backend.cardholder.application.dto.CardHolderResponseDto;
import com.jexis.jexis_backend.cardholder.domain.entities.CardHolder;
import com.jexis.jexis_backend.dispute.application.dto.DisputeAdminResponseDto;
import com.jexis.jexis_backend.dispute.application.dto.DisputeResponseDto;
import com.jexis.jexis_backend.dispute.domain.entities.Dispute;
import com.jexis.jexis_backend.externalAccount.application.dto.ExternalAccountAdminResponseDto;
import com.jexis.jexis_backend.externalAccount.application.dto.ExternalAccountResponseDto;
import com.jexis.jexis_backend.externalAccount.domain.entities.ExternalAccount;
import com.jexis.jexis_backend.member.application.dto.MemberAdminResponseDto;
import com.jexis.jexis_backend.member.application.dto.MemberResponseDto;
import com.jexis.jexis_backend.member.domain.entities.Member;
import com.jexis.jexis_backend.transaction.application.dto.TransactionAdminResponseDto;
import com.jexis.jexis_backend.transaction.application.dto.TransactionResponseDto;
import com.jexis.jexis_backend.transaction.domain.entities.Transaction;
import com.jexis.jexis_backend.user.application.dto.UserAdminResponseDto;
import com.jexis.jexis_backend.user.application.dto.UserResponseDto;
import com.jexis.jexis_backend.user.domain.entities.User;
import com.jexis.jexis_backend.wallet.application.dto.WalletAdminResponseDto;
import com.jexis.jexis_backend.wallet.application.dto.WalletResponseDto;
import com.jexis.jexis_backend.wallet.domain.entities.Wallet;

import java.time.Instant;
import java.util.Objects;

@Service
@Slf4j
public class DtoHelper {
    private final GetPaymentMethodUseCase getPaymentMethodUseCase;

    public DtoHelper(GetPaymentMethodUseCase getPaymentMethodUseCase) {
        this.getPaymentMethodUseCase = getPaymentMethodUseCase;
    }

    public UserResponseDto toUserDto(User user) {
        boolean maskContacts = usingGlobalAccess();
        return new UserResponseDto(
                user.getId(),
                user.getFirstName(),
                user.getLastName(),
                maskContacts ? maskedEmail(user.getEmail()) : user.getEmail(),
                maskContacts ? maskedPhone(user.getPhoneNumber()) : user.getPhoneNumber(),
                user.getRoles(),
                user.getIsActivated(),
                user.getCreatedAt(),
                user.getUpdatedAt(),
                user.getPublicId());
    }

    public AccountResponseDto toAccountDto(Account account) {
        boolean mask = usingGlobalAccess();
        return new AccountResponseDto(
                account.getId(),
                account.getFirstName(),
                account.getLastName(),
                account.getCity(),
                account.getCountry(),
                mask ? null : account.getLine1(),
                mask ? null : account.getLine2(),
                mask ? null : account.getPostalCode(),
                account.getState(),
                mask ? maskedPhone(account.getPhone()) : account.getPhone(),
                mask ? maskedEmail(account.getEmail()) : account.getEmail(),
                account.getConnectAccountId(),
                toUserDto(account.getOwner()),
                account.getCreatedAt(),
                account.getUpdatedAt());
    }

    public CardHolderResponseDto toCardHolderDto(CardHolder cardHolder) {
        return toCardHolderDto(cardHolder, null);
    }

    public CardHolderResponseDto toCardHolderDto(CardHolder cardHolder, CardHolderResponseDto.MemberReference member) {
        boolean mask = usingGlobalAccess();
        return new CardHolderResponseDto(
                cardHolder.getId(),
                toAccountDto(cardHolder.getAccount()),
                toUserDto(cardHolder.getUser()),
                cardHolder.getName(),
                mask ? null : cardHolder.getBillingAddressLine1(),
                mask ? null : cardHolder.getBillingAddressLine2(),
                cardHolder.getBillingCity(),
                cardHolder.getBillingState(),
                cardHolder.getBillingCountry(),
                mask ? null : cardHolder.getBillingPostalCode(),
                cardHolder.getSpendingLimits(),
                cardHolder.getStatus(),
                cardHolder.getCreatedAt(),
                cardHolder.getUpdatedAt(),
                member);
    }

    public WalletResponseDto toWalletDto(Wallet wallet) {
        return new WalletResponseDto(
                wallet.getId(),
                wallet.getName(),
                toAccountDto(wallet.getAccount()),
                wallet.getAvailableBalance(),
                wallet.getCurrency(),
                wallet.getCreatedAt(),
                wallet.getUpdatedAt());
    }

    public CardResponseDto toCardDto(Card card) {
        return new CardResponseDto(
                card.getId(),
                toCardHolderDto(card.getCardHolder()),
                toWalletDto(card.getTreasuryAccount()),
                toUserDto(card.getUser()),
                card.getLast4(),
                card.getStatus(),
                card.getSpendingLimits(),
                card.getBrand(),
                card.getType(),
                card.getCurrency(),
                card.getExpYear(),
                card.getCreatedAt(),
                card.isReplacementPending() ? card.getReplacementReason() : null,
                card.getReplacementCard() == null ? null : card.getReplacementCard().getId(),
                Boolean.TRUE.equals(card.getCardHolder().getIsDeleted()),
                Boolean.TRUE.equals(card.getTreasuryAccount().getIsDeleted()));
    }

    public MemberResponseDto toMemberDto(Member member) {
        return toMemberDto(member, null);
    }

    public MemberResponseDto toMemberDto(Member member, Boolean twoFactorEnabled) {
        return new MemberResponseDto(
                member.getId(),
                toAccountDto(member.getAccount()),
                toUserDto(member.getUser()),
                member.getRole(), member.getDisplayName(), member.getEffectiveDisplayName(), twoFactorEnabled);
    }

    public TransactionResponseDto toTransactionDto(Transaction transaction) {
        return new TransactionResponseDto(
                transaction.getId(),
                toWalletDto(transaction.getWallet()),
                transaction.getType(),
                transaction.getAmount(),
                transaction.getCurrency(),
                transaction.getMerchantAmount(),
                transaction.getMerchantCurrency(),
                transaction.getStatus(),
                transaction.getDirection(),
                transaction.getBankName(),
                transaction.getBankAccountLast4(),
                usingGlobalAccess() ? null : transaction.getRoutingNumber(),
                transaction.getPaymentMethod(),
                transaction.getCard() != null ? toCardDto(transaction.getCard()) : null,
                transaction.getMerchantName(),
                transaction.getMerchantCategory(),
                transaction.getMerchantCity(),
                transaction.getMerchantCountry(),
                transaction.getCreatedAt());
    }

    public AuthorizationResponseDto toAuthorizationDto(Authorization authorization) {
        return new AuthorizationResponseDto(
                authorization.getId(),
                toWalletDto(authorization.getWallet()),
                toCardDto(authorization.getCard()),
                authorization.getApproved(),
                authorization.getAmount(),
                authorization.getCurrency(),
                authorization.getStatus(),
                authorization.getMerchantName(),
                authorization.getMerchantCategory(),
                authorization.getMerchantCity(),
                authorization.getMerchantCountry(),
                authorization.getCreatedAt());
    }

    public DisputeResponseDto toDisputeDto(Dispute dispute) {
        return new DisputeResponseDto(
                dispute.getId(),
                toTransactionDto(dispute.getTransaction()),
                toWalletDto(dispute.getWallet()),
                dispute.getAmount(),
                dispute.getCurrency(),
                dispute.getStatus(),
                dispute.getReason(),
                dispute.getCreatedAt(),
                dispute.getResolvedAt());
    }

    public ExternalAccountResponseDto toExternalAccountDto(ExternalAccount externalAccount) {
        return new ExternalAccountResponseDto(
                externalAccount.getId(),
                toAccountDto(externalAccount.getAccount()),
                externalAccount.getBankName(),
                externalAccount.getLast4(),
                externalAccount.getCountry(),
                externalAccount.getCurrency(),
                externalAccount.isDefault(),
                externalAccount.getCreatedAt());
    }

    // Mask contact details on the server, including nested administrative responses.
    public static String maskedEmail(String email) {
        if (email == null) return null;
        int at = email.lastIndexOf('@');
        return at < 1 ? "***" : email.substring(0, 1) + "***" + email.substring(at);
    }

    private static String maskedPhone(String phone) {
        if (phone == null) return null;
        return phone.length() <= 4 ? "***" : "***" + phone.substring(phone.length() - 4);
    }

    public UserAdminResponseDto toUserAdminDto(User user) {
        if (restrictedDirectory())
            return new UserAdminResponseDto(user.getId(), user.getPublicId(), "", "", null, null,
                    java.util.List.of(), null, false, null, null, null, null);
        return new UserAdminResponseDto(
                user.getId(),
                user.getPublicId(),
                user.getFirstName(),
                user.getLastName(),
                maskedEmail(user.getEmail()),
                maskedPhone(user.getPhoneNumber()),
                user.getRoles(),
                user.getIsActivated(),
                user.isSuspended(),
                user.getIsDeleted(),
                user.getDeletedAt(),
                user.getCreatedAt(),
                user.getUpdatedAt());
    }

    public AccountAdminResponseDto toAccountAdminDto(Account account) {
        if (restrictedDirectory())
            return new AccountAdminResponseDto(account.getId(), account.getFirstName(), account.getLastName(),
                    null, null, null, null, null, null, null, null, null, null, account.getIsDeleted(), null, null, null);
        return new AccountAdminResponseDto(
                account.getId(),
                account.getFirstName(),
                account.getLastName(),
                account.getCity(),
                account.getCountry(),
                null, null, null, // Omit street and postal code from global reads.
                account.getState(),
                maskedPhone(account.getPhone()),
                maskedEmail(account.getEmail()),
                account.getConnectAccountId(),
                toUserAdminDto(account.getOwner()),
                account.getIsDeleted(),
                account.getDeletedAt(),
                account.getCreatedAt(),
                account.getUpdatedAt());
    }

    public CardHolderAdminResponseDto toCardHolderAdminDto(CardHolder cardHolder) {
        return new CardHolderAdminResponseDto(
                cardHolder.getId(),
                cardHolder.getStripeCardHolderId(),
                toAccountAdminDto(cardHolder.getAccount()),
                toUserAdminDto(cardHolder.getUser()),
                restrictedDirectory() ? null : cardHolder.getName(),
                null, null,
                restrictedDirectory() ? null : cardHolder.getBillingCity(),
                restrictedDirectory() ? null : cardHolder.getBillingState(),
                cardHolder.getBillingCountry(),
                null,
                cardHolder.getSpendingLimits(),
                cardHolder.getStatus().toString(),
                cardHolder.getIsDeleted(),
                cardHolder.getDeletedAt(),
                cardHolder.getCreatedAt(),
                cardHolder.getUpdatedAt());
    }

    public WalletAdminResponseDto toWalletAdminDto(Wallet wallet) {
        return new WalletAdminResponseDto(
                wallet.getId(),
                wallet.getName(),
                wallet.getStripeFinancialAccountId(),
                toAccountAdminDto(wallet.getAccount()),
                restrictedDirectory() ? null : wallet.getAvailableBalance(),
                wallet.getCurrency(),
                wallet.getIsDeleted(),
                wallet.getDeletedAt(),
                wallet.getCreatedAt(),
                wallet.getUpdatedAt());
    }

    private static String lastFour(String digits) {
        return digits != null && digits.matches("[0-9]{4}") ? digits : null;
    }

    public CardAdminResponseDto toCardAdminDto(Card card) {
        return new CardAdminResponseDto(
                card.getId(),
                card.getStripeCardId(),
                toCardHolderAdminDto(card.getCardHolder()),
                toWalletAdminDto(card.getTreasuryAccount()),
                toUserAdminDto(card.getUser()),
                lastFour(card.getLast4()),
                card.getStatus().toString(),
                card.getSpendingLimits(),
                card.getBrand(),
                card.getType(),
                card.getCurrency(),
                card.getExpYear(),
                card.getIsDeleted(),
                card.getDeletedAt(),
                card.getCreatedAt(),
                card.getUpdatedAt(),
                card.isReplacementPending(),
                card.getReplacementReason() == null ? null : card.getReplacementReason().name(),
                card.getReplacementCard() == null ? null : card.getReplacementCard().getId());
    }

    public MemberAdminResponseDto toMemberAdminDto(Member member) {
        return new MemberAdminResponseDto(
                member.getId(),
                toAccountAdminDto(member.getAccount()),
                toUserAdminDto(member.getUser()),
                member.getRole().toString(), member.getDisplayName(), member.getEffectiveDisplayName());
    }

    public TransactionAdminResponseDto toTransactionAdminDto(Transaction transaction) {
        return new TransactionAdminResponseDto(
                transaction.getId(),
                toWalletAdminDto(transaction.getWallet()),
                transaction.getStripeTransactionId(),
                transaction.getStripeObjectId(),
                transaction.getType().toString(),
                transaction.getAmount(),
                transaction.getCurrency(),
                transaction.getMerchantAmount(),
                transaction.getMerchantCurrency(),
                transaction.getStatus().toString(),
                transaction.getDirection().toString(),
                transaction.getBankName(),
                lastFour(transaction.getBankAccountLast4()),
                null, // No bank routing details in the admin directory.
                transaction.getPaymentMethod(),
                transaction.getCard() != null ? toCardAdminDto(transaction.getCard()) : null,
                transaction.getMerchantName(),
                transaction.getMerchantCategory(),
                transaction.getMerchantCity(),
                transaction.getMerchantCountry(),
                transaction.getCreatedAt(),
                transaction.getAuthorization() == null ? null : transaction.getAuthorization().getId(),
                transaction.getExpectedArrivalDate(),
                transaction.getStripeCreatedAt());
    }

    public AuthorizationAdminResponseDto toAuthorizationAdminDto(Authorization authorization) {
        return new AuthorizationAdminResponseDto(
                authorization.getId(),
                toWalletAdminDto(authorization.getWallet()),
                authorization.getStripeAuthorizationId(),
                toCardAdminDto(authorization.getCard()),
                authorization.getApproved(),
                authorization.getAmount(),
                authorization.getCurrency(),
                authorization.getStatus().toString(),
                authorization.getMerchantName(),
                authorization.getMerchantCategory(),
                authorization.getMerchantCity(),
                authorization.getMerchantCountry(),
                authorization.getCreatedAt(),
                authorization.getDeclineReason(),
                authorization.getStripeCreatedAt(),
                authorization.getUpdatedAt());
    }

    public DisputeAdminResponseDto toDisputeAdminDto(Dispute dispute) {
        return new DisputeAdminResponseDto(
                dispute.getId(),
                toTransactionAdminDto(dispute.getTransaction()),
                toWalletAdminDto(dispute.getWallet()),
                dispute.getStripeDisputeId(),
                dispute.getAmount(),
                dispute.getCurrency(),
                dispute.getStatus().toString(),
                dispute.getReason() == null ? null : dispute.getReason().toString(),
                dispute.getCreatedAt(),
                dispute.getResolvedAt(),
                dispute.getFundsStatus());
    }

    public ExternalAccountAdminResponseDto toExternalAccountAdminDto(ExternalAccount externalAccount) {
        return new ExternalAccountAdminResponseDto(
                externalAccount.getId(),
                toAccountAdminDto(externalAccount.getAccount()),
                externalAccount.getStripeExternalAccountId(),
                externalAccount.getBankName(),
                lastFour(externalAccount.getLast4()),
                externalAccount.getCountry(),
                externalAccount.getCurrency(),
                externalAccount.isDefault(),
                externalAccount.isDeleted(),
                externalAccount.getDeletedAt(),
                externalAccount.getCreatedAt());
    }

    public PlanResponseDto toPlanDto(Plan plan) {
        PlanStatus status = plan.getStatus() == null ? PlanStatus.PUBLISHED : plan.getStatus();

        return new PlanResponseDto(
                plan.getId(),
                plan.getName(),
                plan.getCode(),
                plan.getDescription(),
                plan.isActive(),
                status,
                status == PlanStatus.DRAFT && plan.isPublishable(),
                plan.getCreatedAt(),
                plan.getDefaultPrice()
        );
    }

    public PaymentMethodResponseDto toPaymentMethodDto(com.stripe.model.PaymentMethod paymentMethod) {
        var card = paymentMethod.getCard();
        var wallet = card == null ? null : card.getWallet();
        var created = paymentMethod.getCreated();
        String type = paymentMethod.getType();
        return new PaymentMethodResponseDto(
                paymentMethod.getId(),
                type == null && card != null ? "card" : type,
                card == null ? null : card.getBrand(),
                card == null ? null : card.getLast4(),
                card == null ? null : Objects.toString(card.getExpMonth(), null),
                card == null ? null : Objects.toString(card.getExpYear(), null),
                wallet == null ? null : wallet.getType(),
                created == null ? null : Instant.ofEpochSecond(created)
        );
    }

    public SubscriptionAdminResponseDto toSubscriptionAdminDto(Subscription subscription) {
        var summary = toSubscriptionDto(subscription, null);
        return new SubscriptionAdminResponseDto(summary.id(), toUserAdminDto(summary.user()),
                toAccountAdminDto(summary.account()), summary.plan(), summary.price(), summary.paymentMethod(),
                summary.status(), summary.currentPeriodStart(), summary.currentPeriodEnd(), summary.cancelAtPeriodEnd(),
                summary.canceledAt(), summary.scheduledPlan(), summary.createdAt(), summary.updatedAt());
    }

    public SubscriptionResponseDto toSubscriptionDto(Subscription subscription) {
        com.stripe.model.PaymentMethod paymentMethod = getPaymentMethodUseCase.execute(
                subscription.getUser().getStripeCustomerId(),
                subscription.getStripePaymentMethodId()
        );

        return toSubscriptionDto(subscription, toPaymentMethodDto(paymentMethod));
    }

    public SubscriptionResponseDto toSubscriptionDtoWithOptionalPaymentMethod(Subscription subscription) {
        String paymentMethodId = subscription.getStripePaymentMethodId();
        String customerId = subscription.getUser() == null
                ? null
                : subscription.getUser().getStripeCustomerId();

        if (paymentMethodId == null || paymentMethodId.isBlank()
                || customerId == null || customerId.isBlank()) {
            return toSubscriptionDto(subscription, null);
        }

        try {
            com.stripe.model.PaymentMethod paymentMethod = getPaymentMethodUseCase.execute(
                    customerId,
                    paymentMethodId
            );
            return toSubscriptionDto(subscription, toPaymentMethodDto(paymentMethod));
        } catch (RuntimeException exception) {
            log.warn(
                    "Could not enrich subscription {} with Stripe payment method {}; returning it without payment details",
                    subscription.getId(),
                    paymentMethodId,
                    exception
            );
            return toSubscriptionDto(subscription, null);
        }
    }

    private SubscriptionResponseDto toSubscriptionDto(
            Subscription subscription,
            PaymentMethodResponseDto paymentMethod
    ) {
        return new SubscriptionResponseDto(
                subscription.getId(),
                subscription.getUser(),
                subscription.getAccount(),
                subscription.getPlan(),
                subscription.getPrice(),
                paymentMethod,
                subscription.getStatus(),
                subscription.getCurrentPeriodStart(),
                subscription.getCurrentPeriodEnd(),
                subscription.isCancelAtPeriodEnd(),
                subscription.getCanceledAt(),
                subscription.getScheduledPlan(),
                subscription.getCreatedAt(),
                subscription.getUpdatedAt()
        );
    }
}
