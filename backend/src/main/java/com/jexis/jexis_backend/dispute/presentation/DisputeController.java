package com.jexis.jexis_backend.dispute.presentation;

import com.jexis.jexis_backend.admin.AdminQuery;
import com.fasterxml.jackson.annotation.JsonUnwrapped;
import com.jexis.jexis_backend.auth.application.dto.AuthUser;
import com.jexis.jexis_backend.common.dtoHelpers.DtoHelper;
import com.jexis.jexis_backend.dispute.application.dto.CreateDisputeDto;
import com.jexis.jexis_backend.dispute.application.dto.DisputePageAdminResponseDto;
import com.jexis.jexis_backend.dispute.application.dto.DisputePageResponseDto;
import com.jexis.jexis_backend.dispute.application.dto.DisputeReason;
import com.jexis.jexis_backend.dispute.application.dto.DisputeResponseDto;
import com.jexis.jexis_backend.dispute.application.dto.DisputeSummary;
import com.jexis.jexis_backend.dispute.application.dto.SubmitDisputeDto;
import com.jexis.jexis_backend.dispute.application.useCases.CreateDisputeUseCase;
import com.jexis.jexis_backend.dispute.application.useCases.GetCardDisputesUseCase;
import com.jexis.jexis_backend.dispute.application.useCases.GetDisputeUseCase;
import com.jexis.jexis_backend.dispute.application.useCases.GetDisputesUseCase;
import com.jexis.jexis_backend.dispute.application.useCases.ProcessDisputeSubmission;
import com.jexis.jexis_backend.dispute.domain.entities.Dispute;
import com.jexis.jexis_backend.dispute.domain.enums.DisputeStatus;
import com.jexis.jexis_backend.dispute.domain.exceptions.DisputeRequestException;
import com.jexis.jexis_backend.dispute.infrastructure.DisputeRepository;
import com.jexis.jexis_backend.transaction.application.useCases.GetTransactionUseCase;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RequestMapping("/")
@RestController
@RequiredArgsConstructor
public class DisputeController {
    private final CreateDisputeUseCase createDisputeUseCase;
    private final ProcessDisputeSubmission process;
    private final DisputeRepository disputes;
    private final GetTransactionUseCase transactions;
    private final GetDisputesUseCase getDisputesUseCase;
    private final GetCardDisputesUseCase getCardDisputesUseCase;
    private final GetDisputeUseCase getDisputeUseCase;
    private final DtoHelper dtoHelper;

    public record DraftResponse(String stripeDisputeId, @JsonUnwrapped DisputeResponseDto details) {}

    @PostMapping("/dispute/create")
    @PreAuthorize("@disputeAuthorization.canCreateDispute(authentication.principal.id(), #body.accountId(), #body.transactionId())")
    public DraftResponse create(@AuthenticationPrincipal AuthUser user, @Valid @RequestBody CreateDisputeDto body) {
        createDisputeUseCase.draft(user.id(), body);
        process.process(body.transactionId());
        var dispute = disputes.findByTransactionId(body.transactionId()).orElse(null);
        if (dispute != null) return new DraftResponse(dispute.getStripeDisputeId(), dtoHelper.toDisputeDto(dispute));

        var summary = createDisputeUseCase.summary(transactions.execute(body.accountId(), body.transactionId()));
        if (summary != null && summary.errorCode() != null) {
            throw new DisputeRequestException(422, summary.errorCode(), "The dispute draft could not be created");
        }
        throw new DisputeRequestException(503, "DISPUTE_DRAFT_PENDING", "The draft is still being processed");
    }

    @GetMapping("/accounts/{accountId}/transactions/{transactionId}/dispute")
    @PreAuthorize("@disputeAuthorization.canViewTransactionDispute(authentication.principal.id(), #accountId, #transactionId)")
    public ResponseEntity<DisputeSummary> status(@PathVariable UUID accountId, @PathVariable UUID transactionId) {
        return ResponseEntity.of(java.util.Optional.ofNullable(
                createDisputeUseCase.summary(transactions.execute(accountId, transactionId))));
    }

    @GetMapping("/accounts/{accountId}/transactions/{transactionId}/dispute/quote")
    @PreAuthorize("@disputeAuthorization.canViewTransactionDispute(authentication.principal.id(), #accountId, #transactionId)")
    public CreateDisputeUseCase.Quote quote(@PathVariable UUID accountId, @PathVariable UUID transactionId) {
        return createDisputeUseCase.quote(accountId, transactionId);
    }

    @PostMapping("/accounts/{accountId}/transactions/{transactionId}/dispute")
    @PreAuthorize("@disputeAuthorization.canSubmit(authentication.principal.id(), #accountId, #transactionId, #body.disputeEvidence().reason())")
    public ResponseEntity<DisputeSummary> submit(@AuthenticationPrincipal AuthUser user, @PathVariable UUID accountId,
                                                  @PathVariable UUID transactionId, @Valid @RequestBody SubmitDisputeDto body) {
        var summary = createDisputeUseCase.submit(accountId, transactionId, user.id(), body);
        return "SUBMISSION_PENDING".equals(summary.status())
                ? ResponseEntity.accepted().body(summary)
                : ResponseEntity.ok(summary);
    }

    @GetMapping("/admin/disputes")
    @PreAuthorize("@adminAuthorization.has('DISPUTES_READ')")
    public DisputePageAdminResponseDto getAllDisputes(
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int pageSize,
            @RequestParam(required = false) UUID accountId,
            @RequestParam(required = false) UUID recordId,
            @RequestParam(required = false) UUID walletId,
            @RequestParam(required = false) UUID transactionId,
            @RequestHeader(value = "X-Jexis-Search", required = false) String encoded,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) DisputeReason reason,
            @RequestParam(required = false) DisputeStatus status,
            @RequestParam(required = false) String sortBy,
            @RequestParam(required = false) String sortDirection) {
        Page<Dispute> disputesPage = getDisputesUseCase.execute(page, pageSize,
                accountId, recordId, walletId, transactionId, AdminQuery.search(encoded, search), reason, status,
                sortBy, sortDirection);
        return mapToPageAdminResponse(disputesPage, page, pageSize);
    }

    @GetMapping("/cards/{cardId}/disputes")
    @PreAuthorize("@disputeAuthorization.canViewCardDisputes(authentication.principal.id(), #cardId)")
    public DisputePageResponseDto getCardDisputes(
            @PathVariable UUID cardId,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int pageSize,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) DisputeReason reason,
            @RequestParam(required = false) DisputeStatus status,
            @RequestParam(required = false) String walletName,
            @RequestParam(required = false) String sortBy,
            @RequestParam(required = false) String sortDirection) {
        Page<Dispute> disputesPage = getCardDisputesUseCase.execute(cardId, page, pageSize, search, reason, status,
                walletName, sortBy, sortDirection);
        return mapToPageResponse(disputesPage, page, pageSize);
    }

    @GetMapping("/disputes/{id}")
    @PreAuthorize("@disputeAuthorization.canView(authentication.principal.id(), #id)")
    public DisputeResponseDto getDispute(@PathVariable UUID id) {
        Dispute dispute = getDisputeUseCase.execute(id);
        return dtoHelper.toDisputeDto(dispute);
    }

    private DisputePageResponseDto mapToPageResponse(Page<Dispute> disputesPage, int page, int pageSize) {
        List<DisputeResponseDto> items = disputesPage.getContent().stream()
                .map(dtoHelper::toDisputeDto)
                .toList();
        return new DisputePageResponseDto(
                items,
                page,
                pageSize,
                disputesPage.getTotalElements(),
                disputesPage.getTotalPages());
    }

    private DisputePageAdminResponseDto mapToPageAdminResponse(Page<Dispute> disputesPage, int page, int pageSize) {
        var items = disputesPage.getContent().stream()
                .map(dtoHelper::toDisputeAdminDto)
                .toList();
        return new DisputePageAdminResponseDto(
                items,
                page,
                pageSize,
                disputesPage.getTotalElements(),
                disputesPage.getTotalPages());
    }
}
