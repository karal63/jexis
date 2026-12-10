import { baseApi } from "@/shared/api/baseApi";

type MinorUnits = string;

export interface PurchaseDay {
    date: string;
    amount: MinorUnits;
}

export interface TransferIssue {
    id: string;
    bankName: string | null;
    bankAccountLast4: string | null;
    amount: MinorUnits;
    currency: string;
    status: "FAILED" | "RETURNED";
}

interface AccountOverview {
    availableBalance: MinorUnits;
    currency: string;
    walletCount: number;
    cardPurchases: { total: MinorUnits; days: PurchaseDay[] };
    transferIssues: TransferIssue[];
}

const accountOverviewApi = baseApi.injectEndpoints({
    endpoints: (builder) => ({
        accountOverview: builder.query<AccountOverview, string>({
            query: (accountId) => `/accounts/${accountId}/overview`,
            providesTags: (_result, _error, id) => [
                { type: "AccountWallets", id },
                { type: "AccountTransactions", id },
            ],
        }),
    }),
});

export const { useAccountOverviewQuery } = accountOverviewApi;
