package com.jexis.jexis_backend.stripe.application.useCases;

import com.stripe.StripeClient;
import com.stripe.exception.StripeException;
import com.stripe.model.treasury.Transaction;
import com.stripe.net.RequestOptions;
import org.springframework.stereotype.Service;

@Service
public class GetStripeTransactionUseCase {
    private final StripeClient client;

    public GetStripeTransactionUseCase(StripeClient client) {
        this.client = client;
    }

    public Transaction forReceivedCredit(String accountId, String creditId) {
        try {
            var options = RequestOptions.builder().setStripeAccount(accountId).build();
            var credit = client.v1().treasury().receivedCredits().retrieve(creditId, options);
            var transaction = execute(accountId, credit.getTransaction());
            if (!creditId.equals(credit.getId()) || !credit.getFinancialAccount().equals(transaction.getFinancialAccount())) {
                throw new IllegalStateException("Card refund conflicts with the treasury transaction");
            }
            return transaction;
        } catch (StripeException e) {
            throw new IllegalStateException("Failed to retrieve card refund", e);
        }
    }

    public Transaction execute(String accountId, String transactionId) {
        try {
            RequestOptions options = RequestOptions.builder()
                    .setStripeAccount(accountId)
                    .build();

            return client.v1()
                    .treasury()
                    .transactions()
                    .retrieve(transactionId, options);

        } catch (StripeException e) {
            throw new RuntimeException("Failed to retrieve transaction", e);
        }
    }
}
