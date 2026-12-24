package com.jexis.jexis_backend.account.application.useCases;

import com.jexis.jexis_backend.account.application.dto.AccountResourceLimitDto;
import com.jexis.jexis_backend.account.domain.enums.AccountResource;
import com.jexis.jexis_backend.account.domain.exception.ResourceLimitException;
import com.jexis.jexis_backend.card.domain.enums.CardStatus;
import com.jexis.jexis_backend.card.infrastructure.CardRepository;
import com.jexis.jexis_backend.cardholder.infrastructure.CardHolderRepository;
import com.jexis.jexis_backend.member.infrastructure.MemberRepository;
import com.jexis.jexis_backend.wallet.infrastructure.WalletRepository;
import com.jexis.jexis_backend.subscription.application.useCases.GetEffectiveSubscriptionEntitlementsUseCase;
import com.jexis.jexis_backend.subscription.domain.entities.Subscription;
import com.jexis.jexis_backend.subscription.domain.enums.SubscriptionStatus;
import com.jexis.jexis_backend.subscription.infrastructure.SubscriptionRepository;

import com.jexis.jexis_backend.subscription.application.dto.EffectiveSubscriptionEntitlementDto;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class CheckAccountResourceLimitUseCase {
    private final GetAccountUseCase getAccountUseCase;
    private final SubscriptionRepository subscriptionRepository;
    private final GetEffectiveSubscriptionEntitlementsUseCase getEntitlements;
    private final CardRepository cardRepository;
    private final MemberRepository memberRepository;
    private final CardHolderRepository cardHolderRepository;
    private final WalletRepository walletRepository;

    public AccountResourceLimitDto execute(UUID accountId, AccountResource resource, long additionalQuantity) {
        if (additionalQuantity < 0) {
            throw new ResourceLimitException(400, "INVALID_QUANTITY", "Quantity must be a nonnegative integer");
        }
        getAccountUseCase.execute(accountId);
        return check(accountId, resource, additionalQuantity, configuration(accountId)).decision();
    }

    public record ResourceCheck(AccountResource resource, EffectiveSubscriptionEntitlementDto.Source source,
                                AccountResourceLimitDto decision) {}

    private record Configuration(List<EffectiveSubscriptionEntitlementDto> entitlements, String denial) {}

    private Configuration configuration(UUID accountId) {
        var subscriptions = eligibleSubscriptions(accountId);
        if (subscriptions.isEmpty()) return new Configuration(List.of(), "NO_ELIGIBLE_SUBSCRIPTION");
        if (subscriptions.size() != 1) return new Configuration(List.of(), "AMBIGUOUS_SUBSCRIPTION");
        return new Configuration(getEntitlements.execute(subscriptions.get(0).getId()), null);
    }

    // Resolve eligibility and overrides once for the whole report. Check one additional unit.
    public List<ResourceCheck> overview(UUID accountId) {
        getAccountUseCase.execute(accountId);
        var config = configuration(accountId);
        return Arrays.stream(AccountResource.values())
                .map(resource -> check(accountId, resource, 1, config)).toList();
    }

    private ResourceCheck check(UUID accountId, AccountResource resource, long quantity, Configuration config) {
        long used = switch (resource) {
            case CARDS -> cardRepository.countResourceUsage(accountId, List.of(CardStatus.active, CardStatus.inactive));
            case MEMBERS -> memberRepository.countByAccountId(accountId);
            case CARDHOLDERS -> cardHolderRepository.countByAccountIdAndIsDeletedFalse(accountId);
            case WALLETS -> walletRepository.countByAccountIdAndIsDeletedFalse(accountId);
        };
        var entitlement = config.entitlements().stream()
                .filter(item -> resource.entitlementKey().equals(item.key())).findFirst();
        if (entitlement.isEmpty()) {
            String reason = config.denial() == null ? "LIMIT_NOT_CONFIGURED" : config.denial();
            return new ResourceCheck(resource, null, denied(used, quantity, reason));
        }
        var item = entitlement.get();
        return new ResourceCheck(resource, item.source(), evaluate(used, quantity, item.value()));
    }

    private AccountResourceLimitDto evaluate(long used, long additionalQuantity, String value) {
        // The entitlement type is a business category; the resource key defines this value as a limit.
        if (value == null || !value.matches("[0-9]+")) {
            return denied(used, additionalQuantity, "INVALID_LIMIT_CONFIGURATION");
        }
        long limit;
        try {
            limit = Long.parseLong(value);
        } catch (NumberFormatException ex) {
            return denied(used, additionalQuantity, "INVALID_LIMIT_CONFIGURATION");
        }
        boolean allowed = used <= limit && additionalQuantity <= limit - used;
        return new AccountResourceLimitDto(allowed, used, limit, Math.max(0, limit - used),
                additionalQuantity, allowed ? null : "LIMIT_EXCEEDED");
    }

    public void requireCapacity(UUID accountId, AccountResource resource, long additionalQuantity) {
        var result = execute(accountId, resource, additionalQuantity);
        if (!result.allowed())
            throw new ResourceLimitException(403, result.reason(), "Account resource limit check denied");
    }

    public void requireEligibleSubscription(UUID accountId) {
        var subscriptions = eligibleSubscriptions(accountId);
        if (subscriptions.size() != 1) {
            throw new ResourceLimitException(403, subscriptions.isEmpty()
                    ? "NO_ELIGIBLE_SUBSCRIPTION" : "AMBIGUOUS_SUBSCRIPTION", "An eligible subscription is required");
        }
    }

    public List<UUID> eligibleSubscriptionIds(UUID accountId) {
        return eligibleSubscriptions(accountId).stream().map(Subscription::getId).toList();
    }

    private List<Subscription> eligibleSubscriptions(UUID accountId) {
        return subscriptionRepository.findEligibleForResourceLimits(accountId, LocalDateTime.now(ZoneOffset.UTC),
                List.of(SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIALING));
    }

    private AccountResourceLimitDto denied(long used, long quantity, String reason) {
        return new AccountResourceLimitDto(false, used, null, 0, quantity, reason);
    }
}
