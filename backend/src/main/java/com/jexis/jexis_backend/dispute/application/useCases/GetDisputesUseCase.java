package com.jexis.jexis_backend.dispute.application.useCases;

import com.jexis.jexis_backend.admin.AdminQuery;
import java.util.UUID;
import com.jexis.jexis_backend.dispute.application.dto.DisputeReason;
import com.jexis.jexis_backend.dispute.domain.entities.Dispute;
import com.jexis.jexis_backend.dispute.domain.enums.DisputeStatus;
import com.jexis.jexis_backend.dispute.infrastructure.DisputeRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;

@Service
public class GetDisputesUseCase {
    private final DisputeRepository disputeRepository;

    public GetDisputesUseCase(DisputeRepository disputeRepository) {
        this.disputeRepository = disputeRepository;
    }

    public Page<Dispute> execute(int page, int pageSize,
            UUID accountId, UUID recordId, UUID walletId, UUID transactionId,
            String search, DisputeReason reason, DisputeStatus status,
            String sortBy, String sortDirection) {
        Pageable pageable = AdminQuery.page(page, pageSize,
                buildSort(sortBy, sortDirection).and(Sort.by("id")));
        return disputeRepository.findDisputesWithFilters(pageable, accountId, recordId, walletId, transactionId,
                AdminQuery.literal(search), reason, status);
    }

    private Sort buildSort(String sortBy, String sortDirection) {
        Sort.Direction direction = AdminQuery.direction(sortDirection);

        String property = switch (sortBy == null ? "" : sortBy.trim().toLowerCase()) {
            case "id" -> "id";
            case "strikedisputeid" -> "stripeDisputeId";
            case "amount" -> "amount";
            case "currency" -> "currency";
            case "status" -> "status";
            case "reason" -> "reason";
            case "wallet", "walletname" -> "wallet.name";
            case "resolvedat" -> "resolvedAt";
            default -> "createdAt";
        };

        return Sort.by(direction, property);
    }

}
