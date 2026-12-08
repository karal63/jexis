package com.jexis.jexis_backend.stripe.application.useCases;

import com.jexis.jexis_backend.card.domain.enums.CardStatus;
import com.jexis.jexis_backend.card.domain.enums.SpendingInterval;
import com.jexis.jexis_backend.common.dto.SpendingLimit;
import com.stripe.StripeClient;
import com.stripe.exception.StripeException;
import com.stripe.net.RequestOptions;
import com.stripe.param.issuing.CardUpdateParams;
import java.util.List;
import org.springframework.stereotype.Service;

@Service
public class UpdateStripeCardUseCase {
    private final StripeClient client;

    public UpdateStripeCardUseCase(StripeClient client) {
        this.client = client;
    }

    public void execute(String accountId, String cardId, CardStatus status) {
        execute(accountId, cardId, status, null);
    }

    public void execute(String accountId, String cardId, CardStatus status, List<SpendingLimit> limits) {
        var params = CardUpdateParams.builder();
        if (status != null) {
            params.setStatus(switch (status) {
                case active -> CardUpdateParams.Status.ACTIVE;
                case inactive -> CardUpdateParams.Status.INACTIVE;
                case canceled -> CardUpdateParams.Status.CANCELED;
            });
        }
        if (limits != null) {
            var stripeLimits = limits.stream()
                    .map(limit -> CardUpdateParams.SpendingControls.SpendingLimit.builder()
                            .setAmount(limit.getAmount())
                            .setInterval(mapInterval(limit.getInterval()))
                            .build())
                    .toList();
            params.setSpendingControls(CardUpdateParams.SpendingControls.builder()
                    .addAllSpendingLimit(stripeLimits)
                    .build());
        }

        try {
            var options = RequestOptions.builder().setStripeAccount(accountId).build();
            client.v1().issuing().cards().update(cardId, params.build(), options);
        } catch (StripeException e) {
            throw new RuntimeException(e.getMessage(), e);
        }
    }

    private CardUpdateParams.SpendingControls.SpendingLimit.Interval mapInterval(SpendingInterval interval) {
        return switch (interval) {
            case daily -> CardUpdateParams.SpendingControls.SpendingLimit.Interval.DAILY;
            case weekly -> CardUpdateParams.SpendingControls.SpendingLimit.Interval.WEEKLY;
            case monthly -> CardUpdateParams.SpendingControls.SpendingLimit.Interval.MONTHLY;
            case yearly -> CardUpdateParams.SpendingControls.SpendingLimit.Interval.YEARLY;
            case all_time -> CardUpdateParams.SpendingControls.SpendingLimit.Interval.ALL_TIME;
            case per_authorization -> CardUpdateParams.SpendingControls.SpendingLimit.Interval.PER_AUTHORIZATION;
        };
    }
}
