package com.jexis.jexis_backend.card.application.useCases;

import com.jexis.jexis_backend.audit.application.CardAudit;
import com.jexis.jexis_backend.card.domain.enums.CardStatus;
import com.jexis.jexis_backend.card.domain.enums.SpendingInterval;
import com.jexis.jexis_backend.card.infrastructure.CardRepository;
import com.jexis.jexis_backend.common.dto.SpendingLimit;
import com.stripe.StripeClient;
import com.stripe.exception.StripeException;
import com.stripe.model.issuing.Card;
import com.stripe.net.RequestOptions;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class SynchronizeCardUseCase {
    private final CardRepository cards;
    private final GetLockedCardUseCase locked;
    private final StripeClient stripe;
    private final CardAudit audit;

    @Transactional
    public void execute(String connectId, String stripeId) {
        var existing = cards.findByStripeCardIdAndIsDeletedFalse(stripeId);
        if (existing.isEmpty()) return;
        var card = locked.execute(existing.get().getId());
        var account = card.getCardHolder().getAccount();
        if (!account.getConnectAccountId().equals(connectId)
                || !account.getId().equals(card.getTreasuryAccount().getAccount().getId())) {
            throw new IllegalStateException("Card does not belong to this connected account");
        }
        if (card.getIsDeleted() || card.isReplacementPending() || card.getStatus() == CardStatus.canceled) return;

        // A delayed snapshot must never undo a later freeze. Read current state under the same lock as edits.
        Card current;
        try {
            current = stripe.v1().issuing().cards().retrieve(stripeId,
                    RequestOptions.builder().setStripeAccount(connectId).build());
        } catch (StripeException ex) {
            throw new IllegalStateException("Could not reconcile card", ex);
        }
        if (!stripeId.equals(current.getId())) throw new IllegalStateException("Unexpected issuing card");
        var status = CardStatus.valueOf(current.getStatus());
        var limits = supportedLimits(current);
        audit.synchronizedFromStripe(card, status, limits);
        card.setStatus(status);
        if (limits != null && !limits.equals(card.getSpendingLimits())) card.setSpendingLimits(limits);
    }

    // Category-specific controls cannot be represented by the local per-interval model.
    private List<SpendingLimit> supportedLimits(Card current) {
        var controls = current.getSpendingControls();
        if (controls == null || controls.getSpendingLimits() == null) return null;
        var seen = EnumSet.noneOf(SpendingInterval.class);
        var limits = new ArrayList<SpendingLimit>();
        for (var limit : controls.getSpendingLimits()) {
            if (limit.getCategories() != null && !limit.getCategories().isEmpty()) return null;
            var interval = SpendingInterval.valueOf(limit.getInterval());
            if (!seen.add(interval)) return null;
            limits.add(new SpendingLimit(limit.getAmount(), interval));
        }
        return limits;
    }
}
