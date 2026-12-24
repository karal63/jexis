package com.jexis.jexis_backend.admin;

import com.jexis.jexis_backend.admin.AdminFinanceController.*;
import java.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Sort;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Repository
@RequiredArgsConstructor
@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
public class FinancialInvestigation {
    private final JdbcClient db;

    public AdminPage<Transfer> transfers(UUID accountId, UUID recordId, UUID transactionId, UUID walletId,
            UUID externalAccountId, String status, String type, String term, int page, int size, String direction) {
        var query = new Query("admin_transfers")
                .filter("account_id", accountId).filter("id", recordId).filter("transaction_id", transactionId)
                .filter("wallet_id", walletId).filter("external_account_id", externalAccountId)
                .filter("status", status).filter("type", type);
        if (term != null) {
            query.where.append("""
                     AND (cast(id as text) ILIKE :term ESCAPE '!' OR cast(transaction_id as text) ILIKE :term ESCAPE '!'
                       OR stripe_transfer_id ILIKE :term ESCAPE '!' OR stripe_transaction_id ILIKE :term ESCAPE '!'
                       OR bank_name ILIKE :term ESCAPE '!' OR wallet_name ILIKE :term ESCAPE '!' OR last4 = :last4)
                    """);
            query.params.put("term", "%" + AdminQuery.literal(term) + "%");
            query.params.put("last4", term);
        }
        return query.page(Transfer.class, """
                *, mismatch OR (status IN ('UNCONFIRMED','AWAITING_EVENT') AND cutoff_at <= now()) AS reconcile
                """, page, size, direction);
    }

    public AdminPage<Event> activity(UUID accountId, UUID recordId, UUID walletId, UUID cardId,
            UUID authorizationId, UUID transactionId, UUID commandId, int page, int size, String direction) {
        return new Query("admin_financial_activity")
                .filter("account_id", accountId).filter("record_id", recordId).filter("wallet_id", walletId)
                .filter("card_id", cardId).filter("authorization_id", authorizationId)
                .filter("transaction_id", transactionId).filter("command_id", commandId)
                .page(Event.class, """
                        id, account_id, record_id, source, event, created_at, status, approved,
                        decline_reason, amount, currency, merchant_name
                        """, page, size, direction);
    }

    public AdminPage<Review> reviews(boolean reconciliation, UUID accountId, String issue,
            int page, int size, String direction) {
        return new Query("admin_financial_reviews")
                .filter("account_id", accountId).filter("issue", issue)
                .filter("reconcile", reconciliation ? true : null)
                .page(Review.class, "*", page, size, direction);
    }

    // Only fixed view/column names reach the SQL text. All filter values are bound.
    private class Query {
        final StringBuilder where;
        final Map<String, Object> params = new HashMap<>();

        Query(String view) {
            where = new StringBuilder(" FROM " + view + " WHERE true");
        }

        Query filter(String column, Object value) {
            if (value != null) {
                where.append(" AND ").append(column).append(" = :").append(column);
                params.put(column, value);
            }
            return this;
        }

        <T> AdminPage<T> page(Class<T> type, String fields, int page, int size, String direction) {
            var request = AdminQuery.page(page, size, Sort.unsorted());
            var order = AdminQuery.direction(direction);
            long count = db.sql("SELECT count(*)" + where).params(params).query(Long.class).single();
            var items = db.sql("SELECT " + fields + where + " ORDER BY created_at " + order
                            + " NULLS LAST, id LIMIT :size OFFSET :offset")
                    .params(params).param("size", size).param("offset", request.getOffset()).query(type).list();
            return new AdminPage<>(items, page, size, count, (int) Math.ceil((double) count / size));
        }
    }
}
