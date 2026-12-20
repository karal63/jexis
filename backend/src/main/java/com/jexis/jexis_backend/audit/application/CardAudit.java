package com.jexis.jexis_backend.audit.application;

import com.jexis.jexis_backend.audit.domain.AuditAction;
import com.jexis.jexis_backend.audit.domain.AuditLog.Change;
import com.jexis.jexis_backend.card.domain.entities.Card;
import com.jexis.jexis_backend.card.domain.enums.CardReplacementReason;
import com.jexis.jexis_backend.card.domain.enums.CardStatus;
import com.jexis.jexis_backend.common.dto.SpendingLimit;
import com.jexis.jexis_backend.cardholder.application.dto.EditCardHolderDto;
import com.jexis.jexis_backend.cardholder.domain.entities.CardHolder;
import com.jexis.jexis_backend.member.infrastructure.MemberRepository;
import com.jexis.jexis_backend.wallet.domain.WalletCurrency;
import java.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import static com.jexis.jexis_backend.audit.domain.AuditAction.*;
import static com.jexis.jexis_backend.audit.domain.AuditLog.ResourceType.*;

@Service
@RequiredArgsConstructor
public class CardAudit {
    private final RecordAuditLogUseCase writer;

    private final MemberRepository members;

    public void invited(UUID accountId, UUID userId) {
        var member = members.findByAccountIdAndUserId(accountId, userId).orElseThrow();
        writer.user(accountId, CARDHOLDER_INVITED, MEMBER, member.getId(), member.getEffectiveDisplayName(),
                Map.of("setupLink", new Change(null, "ISSUED")), Map.of());
    }

    public void holderCreated(CardHolder holder) {
        holderEvent(holder, CARDHOLDER_CREATED, Map.of("status", new Change(null, holder.getStatus().name())));
    }

    public void holderRemoved(CardHolder holder) {
        holderEvent(holder, CARDHOLDER_REMOVED, Map.of("status", new Change(holder.getStatus().name(), "REMOVED")));
    }

    public void holderEdited(CardHolder holder, EditCardHolderDto dto) {
        var changes = new LinkedHashMap<String, Change>();
        if (dto.status() != null && holder.getStatus() != dto.status()) {
            changes.put("status", new Change(holder.getStatus().name(), dto.status().name()));
        }
        if (dto.spendingControls() != null && dto.spendingControls().spendingLimits() != null) {
            changes.putAll(limitChanges(holder.getSpendingLimits(), dto.spendingControls().spendingLimits()));
        }
        var address = dto.billingAddress();
        if (address != null && (changed(holder.getBillingAddressLine1(), address.line1())
                || changed(holder.getBillingAddressLine2(), address.line2())
                || changed(holder.getBillingCity(), address.city())
                || changed(holder.getBillingState(), address.state())
                || changed(holder.getBillingCountry(), address.country())
                || changed(holder.getBillingPostalCode(), address.postalCode()))) {
            changes.put("billingAddress", new Change(null, "UPDATED"));
        }
        if (!changes.isEmpty()) holderEvent(holder, CARDHOLDER_UPDATED, changes);
    }

    private boolean changed(String current, String next) {
        return next != null && !next.equals(current);
    }

    private void holderEvent(CardHolder holder, AuditAction action, Map<String, Change> changes) {
        writer.user(holder.getAccount().getId(), action, CARDHOLDER, holder.getId(), holder.getName(), changes,
                changes.keySet().stream().anyMatch(k -> k.startsWith("limit."))
                        ? Map.of("currency", WalletCurrency.DEFAULT) : Map.of());
    }

    public void issued(Card card) {
        record(card, CARD_ISSUED, Map.of("status", new Change(null, card.getStatus().name())), Map.of(), false);
    }

    public void edited(Card card, CardStatus status, List<SpendingLimit> limits) {
        changed(card, status, limits, false);
    }

    public void synchronizedFromStripe(Card card, CardStatus status, List<SpendingLimit> limits) {
        changed(card, status, limits, true);
    }

    private void changed(Card card, CardStatus status, List<SpendingLimit> limits, boolean stripe) {
        if (status != null && card.getStatus() != status) {
            var action = switch (status) {
                case inactive -> CARD_FROZEN;
                case active -> CARD_UNFROZEN;
                case canceled -> CARD_CANCELED;
            };
            record(card, action, Map.of("status", new Change(card.getStatus().name(), status.name())), Map.of(), stripe);
        }
        if (limits != null) {
            var changes = limitChanges(card.getSpendingLimits(), limits);
            if (!changes.isEmpty()) record(card, CARD_LIMITS_CHANGED, changes, Map.of(), stripe);
        }
    }

    public void removed(Card card) {
        if (card.getStatus() == CardStatus.canceled) {
            record(card, CARD_REMOVED, Map.of("status", new Change("canceled", "REMOVED")), Map.of(), false);
        } else {
            edited(card, CardStatus.canceled, null);
        }
    }

    public void replacementStarted(Card card, CardReplacementReason reason) {
        record(card, CARD_REPLACEMENT_STARTED, Map.of("status", new Change(card.getStatus().name(), "canceled")),
                Map.of("reason", reason.name()), false);
    }

    public void replaced(Card card, Card replacement) {
        record(card, CARD_REPLACED, Map.of("card", new Change(label(card), label(replacement))),
                Map.of("replacementId", replacement.getId().toString()), false);
    }

    private void record(Card card, AuditAction action, Map<String, Change> changes,
            Map<String, String> extra, boolean stripe) {
        var accountId = card.getCardHolder().getAccount().getId();
        var metadata = new HashMap<>(extra);
        metadata.put("wallet", card.getTreasuryAccount().getName());
        metadata.put("currency", card.getCurrency());
        if (stripe) writer.stripe(accountId, action, CARD, card.getId(), label(card), changes, metadata);
        else writer.user(accountId, action, CARD, card.getId(), label(card), changes, metadata);
    }

    private String label(Card card) {
        var digits = card.getLast4();
        return card.getBrand() + (digits != null && digits.matches("[0-9]{4}") ? " •• " + digits : "");
    }

    // Compare by interval, independent of list order and the identity of deserialized objects.
    static Map<String, Change> limitChanges(List<SpendingLimit> before, List<SpendingLimit> after) {
        var old = limitsByInterval(before);
        var next = limitsByInterval(after);
        var fields = new TreeSet<>(old.keySet());
        fields.addAll(next.keySet());
        var changes = new LinkedHashMap<String, Change>();
        for (String field : fields) {
            if (!Objects.equals(old.get(field), next.get(field))) {
                changes.put(field, new Change(old.get(field), next.get(field)));
            }
        }
        return changes;
    }

    private static Map<String, String> limitsByInterval(List<SpendingLimit> limits) {
        var values = new HashMap<String, String>();
        if (limits != null) {
            for (var limit : limits) values.put("limit." + limit.getInterval().name(), limit.getAmount().toString());
        }
        return values;
    }
}
