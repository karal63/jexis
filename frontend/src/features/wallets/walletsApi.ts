import { baseApi } from "@/shared/api/baseApi";
import type { ListPage, ListQuery } from "@/shared/lib/useServerList";

export interface Wallet {
    id: string;
    name: string;
    currency: string;
    availableBalance: number;
    createdAt: string;
    updatedAt: string;
}

export type WalletKey = { accountId: string; walletId: string };

export interface PayoutBankAccount {
    id: string;
    bankName: string | null;
    last4: string;
    currency: string;
    country: string;
    isDefault: boolean;
}

export interface Withdrawal {
    requestKey: string;
    externalAccountId: string;
    amount: number;
    currency: string;
    description?: string;
}

const accountWallets = (accountId: string) => `/accounts/${accountId}/wallets`;
export const walletPath = ({ accountId, walletId }: WalletKey) =>
    `${accountWallets(accountId)}/${walletId}`;
const tags = (id: string) => [{ type: "AccountWallets" as const, id }];

const walletsApi = baseApi.injectEndpoints({
    endpoints: (builder) => ({
        accountWallets: builder.query<ListPage<Wallet>, { accountId: string; params: ListQuery }>({
            query: ({ accountId, params }) => ({ url: accountWallets(accountId), params }),
            providesTags: (_result, _error, { accountId }) => tags(accountId),
        }),
        accountWallet: builder.query<Wallet, WalletKey>({
            query: walletPath,
            providesTags: (_result, _error, { accountId }) => tags(accountId),
        }),
        createWallet: builder.mutation<Wallet, { accountId: string; name: string }>({
            query: (body) => ({
                url: "/wallets/create-treasury-account",
                method: "POST",
                body,
            }),
            invalidatesTags: (_result, error, { accountId }) => (error ? [] : tags(accountId)),
        }),
        renameWallet: builder.mutation<Wallet, WalletKey & { name: string }>({
            query: ({ name, ...wallet }) => ({
                url: `${walletPath(wallet)}/edit`,
                method: "PATCH",
                body: { name },
            }),
            invalidatesTags: (_result, error, { accountId }) => (error ? [] : tags(accountId)),
        }),
        closeWallet: builder.mutation<void, WalletKey>({
            query: (wallet) => ({
                url: `${walletPath(wallet)}/close`,
                method: "POST",
                responseHandler: "content-type",
            }),
            invalidatesTags: (_result, error, { accountId }) => (error ? [] : tags(accountId)),
        }),
        payoutBankAccounts: builder.query<PayoutBankAccount[], string>({
            query: (accountId) => ({
                url: `/accounts/${accountId}/external-accounts`,
                params: { current: "true", pageSize: 100 },
                cache: "no-store",
            }),
            transformResponse: (result: ListPage<PayoutBankAccount>) => result.items,
            keepUnusedDataFor: 0,
        }),
        withdrawFromWallet: builder.mutation<void, WalletKey & Withdrawal>({
            query: ({ walletId, requestKey, accountId: _accountId, ...body }) => ({
                url: `/wallets/${walletId}/create-outbound-transfer`,
                method: "POST",
                headers: { "Idempotency-Key": requestKey },
                body,
                responseHandler: "content-type",
            }),
            invalidatesTags: (_result, error, { accountId }) =>
                error ? [] : [...tags(accountId), { type: "AccountTransactions", id: accountId }],
        }),
    }),
});

export const {
    useAccountWalletsQuery,
    useAccountWalletQuery,
    useCreateWalletMutation,
    useRenameWalletMutation,
    useCloseWalletMutation,
    usePayoutBankAccountsQuery,
    useWithdrawFromWalletMutation,
} = walletsApi;
