package com.jexis.jexis_backend.card.application.useCases;

import com.jexis.jexis_backend.authorization.infrastructure.AuthorizationRepository;
import com.jexis.jexis_backend.card.application.dto.CardSpendingLimitUsageDto;
import com.jexis.jexis_backend.card.domain.entities.Card;
import com.jexis.jexis_backend.card.domain.enums.SpendingInterval;
import com.jexis.jexis_backend.card.domain.exceptions.CardNotFoundException;
import com.jexis.jexis_backend.card.infrastructure.CardRepository;
import com.jexis.jexis_backend.transaction.infrastructure.TransactionRepository;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.temporal.TemporalAdjusters;
import java.util.EnumMap;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class GetCardSpendingLimitUsageUseCase {
    private final GetCardUseCase getCard;
    private final CardRepository cards;
    private final TransactionRepository transactions;
    private final AuthorizationRepository authorizations;

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public List<CardSpendingLimitUsageDto> execute(UUID accountId, UUID cardId) {
        return calculate(accountId, cardId, LocalDateTime.now(ZoneOffset.UTC));
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public List<CardSpendingLimitUsageDto> executeForUser(UUID accountId, UUID cardId, UUID userId) {
        var card = getCard.execute(accountId, cardId);
        if (!card.getUser().getId().equals(userId)) throw new CardNotFoundException();
        return calculate(accountId, card, LocalDateTime.now(ZoneOffset.UTC));
    }

    List<CardSpendingLimitUsageDto> calculate(UUID accountId, UUID cardId, LocalDateTime now) {
        return calculate(accountId, getCard.execute(accountId, cardId), now);
    }

    private List<CardSpendingLimitUsageDto> calculate(UUID accountId, Card card, LocalDateTime now) {
        var limits = card.getSpendingLimits();
        if (limits == null || limits.isEmpty()) return List.of();

        var windows = new EnumMap<SpendingInterval, Window>(SpendingInterval.class);
        for (var limit : limits) {
            if (limit.getInterval() != SpendingInterval.per_authorization) {
                windows.put(limit.getInterval(), Window.current(limit.getInterval(), now.toLocalDate()));
            }
        }
        if (windows.isEmpty()) {
            return limits.stream().map(limit -> new CardSpendingLimitUsageDto(
                    limit.getInterval(), limit.getAmount(), null, null, null)).toList();
        }

        var earliest = windows.values().stream().map(Window::start).min(LocalDate::compareTo).orElseThrow();
        var cardIds = replacementChain(accountId, card.getId());
        var purchases = transactions.summarizeCardLimitPurchases(
                cardIds, card.getCurrency(), earliest.atStartOfDay(), now);
        var holds = authorizations.findCardLimitHolds(
                cardIds, card.getCurrency(), earliest.atStartOfDay(), now);

        return limits.stream().map(limit -> {
            var window = windows.get(limit.getInterval());
            if (window == null) {
                return new CardSpendingLimitUsageDto(limit.getInterval(), limit.getAmount(), null, null, null);
            }
            long posted = purchases.stream().filter(purchase -> window.includes(purchase.getDay()))
                    .mapToLong(purchase -> purchase.getAmount().longValueExact()).sum();
            long pending = holds.stream().filter(hold -> window.includes(hold.getDay()))
                    .mapToLong(hold -> Math.max(0, hold.getAmount().longValueExact())).sum();
            var resetsAt = window.end() == null ? null : window.end().atStartOfDay().toInstant(ZoneOffset.UTC);
            return new CardSpendingLimitUsageDto(limit.getInterval(), limit.getAmount(), posted, pending, resetsAt);
        }).toList();
    }

    private Set<UUID> replacementChain(UUID accountId, UUID cardId) {
        var ids = new HashSet<UUID>();
        UUID current = cardId;
        while (current != null && ids.add(current)) {
            current = cards.findPredecessorId(accountId, current).orElse(null);
        }
        return ids;
    }

    private record Window(LocalDate start, LocalDate end) {
        static Window current(SpendingInterval interval, LocalDate today) {
            var weekStart = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.SUNDAY));
            var monthStart = today.withDayOfMonth(1);
            var yearStart = today.withDayOfYear(1);
            return switch (interval) {
                case daily -> new Window(today, today.plusDays(1));
                case weekly -> new Window(weekStart, weekStart.plusWeeks(1));
                case monthly -> new Window(monthStart, monthStart.plusMonths(1));
                case yearly -> new Window(yearStart, yearStart.plusYears(1));
                case all_time -> new Window(LocalDate.of(1, 1, 1), null);
                case per_authorization -> throw new IllegalArgumentException("An authorization has no usage window");
            };
        }

        boolean includes(LocalDate day) {
            return !day.isBefore(start);
        }
    }
}
