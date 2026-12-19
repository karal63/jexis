package com.jexis.jexis_backend.dispute.application.useCases;

import com.jexis.jexis_backend.account.domain.entities.Account;
import com.jexis.jexis_backend.card.domain.entities.Card;
import com.jexis.jexis_backend.cardholder.domain.entities.CardHolder;
import com.jexis.jexis_backend.dispute.application.dto.DisputeEvidenceDto;
import com.jexis.jexis_backend.dispute.application.dto.DisputeReason;
import com.jexis.jexis_backend.dispute.application.dto.SubmitDisputeDto;
import com.jexis.jexis_backend.dispute.application.dto.fraudulent.FraudulentEvidenceDto;
import com.jexis.jexis_backend.dispute.domain.entities.DisputeSubmission;
import com.jexis.jexis_backend.dispute.domain.enums.DisputeStatus;
import com.jexis.jexis_backend.dispute.domain.exceptions.DisputeRequestException;
import com.jexis.jexis_backend.dispute.infrastructure.DisputeRepository;
import com.jexis.jexis_backend.dispute.infrastructure.DisputeSubmissionRepository;
import com.jexis.jexis_backend.dispute.infrastructure.DisputeTransactionLock;
import com.jexis.jexis_backend.stripe.application.useCases.GetStripeDebitTransactionUseCase;
import com.jexis.jexis_backend.stripe.application.useCases.createStripeDispute.StripeIssuingDisputes;
import com.jexis.jexis_backend.transaction.application.useCases.GetTransactionUseCase;
import com.jexis.jexis_backend.transaction.domain.entities.Transaction;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionDirection;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionStatus;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionType;
import com.jexis.jexis_backend.transaction.infrastructure.TransactionRepository;
import com.jexis.jexis_backend.wallet.domain.entities.Wallet;
import com.stripe.exception.ApiConnectionException;
import com.stripe.model.issuing.Dispute;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class ProcessDisputeSubmissionTest {
    private final UUID accountId = UUID.randomUUID();
    private final UUID purchaseId = UUID.randomUUID();
    private final UUID filer = UUID.randomUUID();
    private final Transaction purchase = purchase();
    private final GetTransactionUseCase transactions = mock(GetTransactionUseCase.class);
    private final TransactionRepository purchaseRepo = mock(TransactionRepository.class);
    private final DisputeSubmissionRepository commands = mock(DisputeSubmissionRepository.class);
    private final DisputeRepository disputes = mock(DisputeRepository.class);
    private final StripeIssuingDisputes stripe = mock(StripeIssuingDisputes.class);
    private final DisputeTransactionLock lock = mock(DisputeTransactionLock.class);
    private final JsonMapper json = JsonMapper.builder().build();
    private final SynchronizeDisputeUseCase synchronize = new SynchronizeDisputeUseCase(
            mock(com.jexis.jexis_backend.audit.application.DisputeAudit.class), disputes, purchaseRepo, lock, mock(GetStripeDebitTransactionUseCase.class));
    private final CreateDisputeUseCase create = new CreateDisputeUseCase(mock(com.jexis.jexis_backend.audit.application.DisputeAudit.class), transactions, disputes, commands, lock, stripe, json);
    private final ProcessDisputeSubmission processor = new ProcessDisputeSubmission(
            transactions, commands, disputes, lock, synchronize, stripe, json);
    private final AtomicReference<DisputeSubmission> command = new AtomicReference<>();
    private final AtomicReference<com.jexis.jexis_backend.dispute.domain.entities.Dispute> stored = new AtomicReference<>();
    private final StripeIssuingDisputes.Capture capture = new StripeIssuingDisputes.Capture("ipi_1", null, 1, "usd", 800);

    @BeforeEach
    void configure() throws Exception {
        when(transactions.execute(accountId, purchaseId)).thenReturn(purchase);
        when(transactions.execute(purchaseId)).thenReturn(purchase);
        when(purchaseRepo.findByStripeObjectId("ipi_1")).thenReturn(Optional.of(purchase));
        when(commands.findById(purchaseId)).thenAnswer(invocation -> Optional.ofNullable(command.get()));
        when(commands.save(any())).thenAnswer(invocation -> {
            DisputeSubmission submission = invocation.getArgument(0);
            command.set(submission);
            return submission;
        });
        when(disputes.findByTransactionId(purchaseId)).thenAnswer(invocation -> Optional.ofNullable(stored.get()));
        when(disputes.save(any())).thenAnswer(invocation -> {
            var dispute = invocation.<com.jexis.jexis_backend.dispute.domain.entities.Dispute>getArgument(0);
            dispute.setId(UUID.randomUUID());
            stored.set(dispute);
            return dispute;
        });
        when(stripe.capture("acct_1", "ipi_1", "ic_1")).thenReturn(capture);
    }

    @Test
    void recordsOneCommandAndCommitsDraftBeforeSeparateSubmitStep() throws Exception {
        var queued = queue("800");
        assertThat(queued.status()).isEqualTo("SUBMISSION_PENDING");
        assertThat(queued.reportedAt()).isEqualTo(command.get().getConfirmedAt()).isNotNull();
        var operation = command.get().getOperationId().toString();
        assertThat(queue("800").status()).isEqualTo("SUBMISSION_PENDING");
        assertThat(command.get().getOperationId()).hasToString(operation);
        verifyNoInteractions(stripe);

        var draft = providerDispute("unsubmitted");
        when(stripe.create(eq("acct_1"), eq(capture), any(), eq(operation))).thenReturn(draft);
        when(stripe.retrieve("acct_1", draft.getId())).thenReturn(draft);
        when(stripe.submit(eq("acct_1"), eq(draft), any(), eq(operation))).thenReturn(providerDispute("submitted"));
        processor.process(purchaseId);
        assertThat(stored.get().getStripeDisputeId()).isEqualTo(draft.getId());
        verify(stripe, never()).submit(any(), any(), any(), any());

        processor.process(purchaseId);
        assertThat(create.summary(purchase).status()).isEqualTo("UNDER_REVIEW");
        assertThat(command.get().getNextAttemptAt()).isNull();
        assertThat(command.get().getEvidence()).isNull();
    }

    @Test
    void rejectsAmountsAboveTheOutstandingCaptureAndAllowsCorrection() throws Exception {
        queue("1000");
        var firstOperation = command.get().getOperationId();
        processor.process(purchaseId);
        assertThat(create.summary(purchase).errorCode()).isEqualTo("DISPUTE_INVALID_AMOUNT");
        verify(stripe, never()).create(any(), any(), any(), any());
        assertThat(queue("800").status()).isEqualTo("SUBMISSION_PENDING");
        assertThat(command.get().getOperationId()).isNotEqualTo(firstOperation);
    }

    @Test
    void reconcilesLostCreateResponseWithoutSendingASecondWrite() throws Exception {
        queue("800");
        var operation = command.get().getOperationId().toString();
        when(stripe.create(eq("acct_1"), eq(capture), any(), eq(operation)))
                .thenThrow(new ApiConnectionException("Lost response"));
        processor.process(purchaseId);
        assertThat(create.summary(purchase).status()).isEqualTo("SUBMISSION_PENDING");

        command.get().setNextAttemptAt(Instant.now().minusSeconds(1));
        command.get().setFirstAttemptAt(Instant.now().minus(24, ChronoUnit.HOURS));
        when(stripe.find("acct_1", capture)).thenReturn(List.of(providerDispute("submitted")));
        processor.process(purchaseId);

        assertThat(create.summary(purchase).status()).isEqualTo("UNDER_REVIEW");
        verify(stripe).create(eq("acct_1"), eq(capture), any(), eq(operation));
        verify(stripe, never()).submit(any(), any(), any(), any());
    }

    @Test
    void importsEarlyWebhookAndIgnoresOldOrCrossAccountStatusChanges() {
        assertThat(synchronize.fromEvent("acct_other", providerDispute("won"), 10L, null)).isEmpty();
        assertThat(stored.get()).isNull();
        synchronize.fromEvent("acct_1", providerDispute("won"), 10L, "REINSTATED");
        synchronize.fromEvent("acct_1", providerDispute("unsubmitted"), 9L, "RESCINDED");
        assertThat(stored.get().getStatus()).isEqualTo(DisputeStatus.WON);
        assertThat(stored.get().getFundsStatus()).isEqualTo("REINSTATED");
        assertThat(stored.get().getResolvedAt()).isNotNull();
        assertThat(create.summary(purchase).fundsChangedAt()).isEqualTo(Instant.ofEpochSecond(10));
    }

    @Test
    void requiresAnExplicitFraudConfirmationAndBlocksConflictingPendingRequests() {
        assertThatThrownBy(() -> create.submit(accountId, purchaseId, filer, new SubmitDisputeDto("800", evidence(), false)))
                .isInstanceOf(DisputeRequestException.class).hasMessageContaining("Confirm");
        queue("800");
        assertThatThrownBy(() -> queue("700")).isInstanceOf(DisputeRequestException.class)
                .hasMessageContaining("already being processed");
    }

    private com.jexis.jexis_backend.dispute.application.dto.DisputeSummary queue(String amount) {
        return create.submit(accountId, purchaseId, filer, new SubmitDisputeDto(amount, evidence(), true));
    }

    private static DisputeEvidenceDto evidence() {
        return new DisputeEvidenceDto(null, null, new FraudulentEvidenceDto(null, "No participation"),
                null, null, null, null, DisputeReason.fraudulent, null);
    }

    private Transaction purchase() {
        var account = new Account("owner@example.com", "acct_1", null);
        account.setId(accountId);
        var wallet = new Wallet("Operating", "fa_1", account);
        var holder = new CardHolder();
        holder.setAccount(account);
        var card = new Card("ic_1", holder, wallet, null, "4242", null, "visa", "virtual", "usd", 2030L);
        var transaction = new Transaction(wallet, "trxn_1", "ipi_1", TransactionType.CARD_TRANSACTION,
                -1000L, "usd", TransactionStatus.COMPLETED, TransactionDirection.DEBIT);
        transaction.setId(purchaseId);
        transaction.setCard(card);
        return transaction;
    }

    private static Dispute providerDispute(String status) {
        var result = new Dispute();
        result.setId("idp_1");
        result.setStatus(status);
        result.setAmount(800L);
        result.setCurrency("usd");
        result.setTransaction("ipi_1");
        var evidence = new Dispute.Evidence();
        evidence.setReason("fraudulent");
        result.setEvidence(evidence);
        return result;
    }
}
