package com.jexis.jexis_backend.stripe.application.useCases.createStripeDispute;

import com.jexis.jexis_backend.dispute.application.dto.CreateDisputeDto;
import com.jexis.jexis_backend.dispute.domain.exceptions.DisputeRequestException;
import com.stripe.StripeClient;
import com.stripe.exception.StripeException;
import com.stripe.model.issuing.Dispute;
import com.stripe.model.issuing.Transaction;
import com.stripe.net.RequestOptions;
import com.stripe.param.issuing.DisputeCreateParams;
import com.stripe.param.issuing.DisputeListParams;
import com.stripe.param.issuing.DisputeUpdateParams;
import java.math.BigInteger;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class StripeIssuingDisputes {
    private final StripeClient client;
    private final CreateStripeDisputeUseCase create;

    public record Capture(String id, String receivedDebit, long created, String currency, long outstanding) {}

    public Capture capture(String account, String purchaseId, String cardId) throws StripeException {
        var options = options(account);
        var transaction = client.v1().issuing().transactions().retrieve(purchaseId, options);
        if (!"capture".equals(transaction.getType()) || !cardId.equals(transaction.getCard())
                || transaction.getAmount() == null || transaction.getAmount() >= 0) {
            throw new DisputeRequestException(422, "DISPUTE_NOT_CAPTURED", "Only captured card purchases can be disputed");
        }
        var receivedDebit = transaction.getTreasury() == null ? null : transaction.getTreasury().getReceivedDebit();
        BigInteger amount = BigInteger.valueOf(transaction.getAmount()).abs();
        if (transaction.getAuthorization() != null) {
            var linked = client.v1().issuing().authorizations().retrieve(transaction.getAuthorization(), options).getTransactions();
            // The authorization links refunds to a group of captures. Deduct automatically only
            // when the group identifies this purchase unambiguously.
            if (linked != null && linked.stream().filter(item -> "capture".equals(item.getType())).count() == 1
                    && linked.stream().anyMatch(item -> purchaseId.equals(item.getId()))) {
                amount = amount.subtract(linked.stream()
                        .filter(item -> "refund".equals(item.getType()) && cardId.equals(item.getCard())
                                && transaction.getCurrency().equalsIgnoreCase(item.getCurrency()))
                        .map(Transaction::getAmount).filter(Objects::nonNull).map(BigInteger::valueOf)
                        .reduce(BigInteger.ZERO, BigInteger::add).max(BigInteger.ZERO));
            }
        }
        return new Capture(purchaseId, receivedDebit, transaction.getCreated(), transaction.getCurrency(),
                amount.max(BigInteger.ZERO).min(BigInteger.valueOf(Long.MAX_VALUE)).longValueExact());
    }

    public List<Dispute> find(String account, Capture capture) throws StripeException {
        var disputes = client.v1().issuing().disputes();
        var options = options(account);
        var matches = new ArrayList<Dispute>();
        for (var dispute : disputes.list(
                DisputeListParams.builder().setTransaction(capture.id()).setLimit(100L).build(),
                options).autoPagingIterable()) {
            if (matches(dispute, capture)) matches.add(dispute);
        }
        // Treasury disputes can identify the purchase solely by the received debit.
        if (matches.isEmpty() && capture.receivedDebit() != null) {
            var params = DisputeListParams.builder().setLimit(100L)
                    .setCreated(DisputeListParams.Created.builder().setGte(capture.created()).build()).build();
            for (var dispute : disputes.list(params, options).autoPagingIterable()) {
                if (matches(dispute, capture)) matches.add(dispute);
            }
        }
        return matches;
    }

    public static boolean matches(Dispute dispute, Capture capture) {
        if (dispute.getTransaction() != null) return capture.id().equals(dispute.getTransaction());
        return capture.receivedDebit() != null && dispute.getTreasury() != null
                && capture.receivedDebit().equals(dispute.getTreasury().getReceivedDebit());
    }

    public Dispute retrieve(String account, String stripeId) throws StripeException {
        return client.v1().issuing().disputes().retrieve(stripeId, options(account));
    }

    public Dispute create(String account, Capture capture, CreateDisputeDto body, String operation)
            throws StripeException {
        return create.execute(body, account, capture.id(), capture.receivedDebit(), operation);
    }

    public Dispute submit(String account, Dispute draft, CreateDisputeDto body, String operation)
            throws StripeException {
        if (draft.getMetadata() == null || !operation.equals(draft.getMetadata().get("jexis_dispute_operation"))) {
            var evidence = DisputeCreateParams.builder().setEvidence(create.evidence(body)).build().toMap().get("evidence");
            var params = DisputeUpdateParams.builder().putExtraParam("evidence", evidence).build();
            client.v1().issuing().disputes().update(draft.getId(), params, options(account, operation + ":evidence"));
        }
        return client.v1().issuing().disputes().submit(draft.getId(), options(account, operation + ":submit"));
    }

    private static RequestOptions options(String account) {
        return RequestOptions.builder().setStripeAccount(account).build();
    }

    private static RequestOptions options(String account, String key) {
        return RequestOptions.builder().setStripeAccount(account).setIdempotencyKey(key).build();
    }
}
