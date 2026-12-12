import type { Authorization } from "@/features/members/membersApi";
import { baseApi } from "@/shared/api/baseApi";
import type { ListPage, ListQuery } from "@/shared/lib/useServerList";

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
        }),
        accountTransaction: builder.query<
            AccountTransaction,
            { accountId: string; transactionId: string }
        >({
            query: ({ accountId, transactionId }) =>
                `${accountTransactions(accountId)}/${transactionId}`,
        }),
    }),
});

export const {
    useAccountTransactionsQuery,
    useAccountTransactionQuery,
    useAccountAuthorizationsQuery,
    useMyAuthorizationsQuery,
} = transactionsApi;
