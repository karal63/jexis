import type { Authorization } from "@/features/members/membersApi";
import { baseApi } from "@/shared/api/baseApi";
import type { ListPage, ListQuery } from "@/shared/lib/useServerList";

export interface TransactionDispute {
    id: string | null;
    status: string;
    reason: string | null;
    amount: string;
    currency: string;
    fundsStatus: "REINSTATED" | "RESCINDED" | null;
    errorCode: string | null;
    resolvedAt: string | null;
    reportedAt?: string | null;
    openedAt?: string | null;
    fundsChangedAt?: string | null;
}

type TransactionKey = { accountId: string; transactionId: string };

export interface AccountTransaction {
    id: string;
    type: string;
    amount: string;
    currency: string;
    merchantAmount: string | null;
    merchantCurrency: string | null;
    status: string;
    direction: string;
    bankName: string | null;
    bankAccountLast4: string | null;
    paymentMethod: string | null;
    merchantName: string | null;
    merchantCategory: string | null;
    merchantCity: string | null;
    merchantCountry: string | null;
    wallet: { id: string; name: string; deleted: boolean };
    card: { id: string; last4: string; deleted: boolean } | null;
    createdAt: string;
    expectedArrivalDate?: string | null;
    dispute?: TransactionDispute;
}

const accountTransactions = (accountId: string) => `/accounts/${accountId}/transactions`;
const personalTransactions = (accountId: string) => `/accounts/${accountId}/my-transactions`;

const transactionsApi = baseApi.injectEndpoints({
    endpoints: (builder) => ({
        accountTransactions: builder.query<
            ListPage<AccountTransaction>,
            { accountId: string; params: ListQuery; personal?: boolean }
        >({
            query: ({ accountId, params, personal }) => ({
                url: personal ? personalTransactions(accountId) : accountTransactions(accountId),
                params,
            }),
            providesTags: (_result, _error, { accountId }) => [
                { type: "AccountTransactions", id: accountId },
            ],
        }),
        accountAuthorizations: builder.query<
            ListPage<Authorization>,
            { accountId: string; params: ListQuery }
        >({
            query: ({ accountId, params }) => ({
                url: `${accountTransactions(accountId)}/authorizations`,
                params,
            }),
        }),
        myAuthorizations: builder.query<
            ListPage<Authorization>,
            { accountId: string; params: ListQuery }
        >({
            query: ({ accountId, params }) => ({
                url: `${personalTransactions(accountId)}/authorizations`,
                params,
            }),
            providesTags: (_result, _error, { accountId }) => [
                { type: "AccountCards", id: accountId },
            ],
        }),
        accountTransaction: builder.query<
            AccountTransaction,
            TransactionKey & { personal?: boolean }
        >({
            query: ({ accountId, transactionId, personal }) =>
                `${personal ? personalTransactions(accountId) : accountTransactions(accountId)}/${transactionId}`,
            providesTags: (_result, _error, { transactionId }) => [
                { type: "AccountTransactions", id: transactionId },
            ],
        }),
        disputeQuote: builder.query<{ amount: string; currency: string }, TransactionKey>({
            query: ({ accountId, transactionId }) =>
                `${accountTransactions(accountId)}/${transactionId}/dispute/quote`,
        }),
        reportUnauthorizedPurchase: builder.mutation<
            TransactionDispute,
            TransactionKey & { amount: string }
        >({
            query: ({ accountId, transactionId, amount }) => ({
                url: `${accountTransactions(accountId)}/${transactionId}/dispute`,
                method: "POST",
                body: {
                    amount,
                    confirmedUnauthorized: true,
                    disputeEvidence: {
                        reason: "fraudulent",
                        fraudulent: {
                            explanation: "The cardholder did not participate in this purchase.",
                        },
                    },
                },
            }),
            invalidatesTags: (_result, _error, { transactionId }) => [
                { type: "AccountTransactions", id: transactionId },
            ],
        }),
        freezeAuthorizationCard: builder.mutation<
            { id: string; status: "inactive" | "canceled" },
            { accountId: string; authorizationId: string }
        >({
            query: ({ accountId, authorizationId }) => ({
                url: `/accounts/${accountId}/authorizations/${authorizationId}/freeze-card`,
                method: "POST",
            }),
            invalidatesTags: (_result, _error, { accountId }) => [
                { type: "AccountCards", id: accountId },
            ],
        }),
    }),
});

export const {
    useAccountTransactionsQuery,
    useAccountTransactionQuery,
    useAccountAuthorizationsQuery,
    useMyAuthorizationsQuery,
    useDisputeQuoteQuery,
    useReportUnauthorizedPurchaseMutation,
    useFreezeAuthorizationCardMutation,
} = transactionsApi;
