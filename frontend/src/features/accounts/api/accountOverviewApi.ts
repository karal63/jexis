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

export interface PendingTransfer {
    id: string;
    bankName: string | null;
    bankAccountLast4: string | null;
    amount: MinorUnits;
    currency: string;
    expectedArrivalDate: string | null;
}

export interface PendingTransferGroup {
    count: number;
    amount: MinorUnits;
    items: PendingTransfer[];
}

export interface WalletBalance {
    id: string;
    name: string;
    availableBalance: MinorUnits;
    currency: string;
}

export interface CashFlow {
    moneyIn: MinorUnits;
    moneyOut: MinorUnits;
    net: MinorUnits;
}

interface AccountOverview {
    availableBalance: MinorUnits;
    currency: string;
    walletCount: number;
    walletBalances: WalletBalance[];
    cardPurchases: { total: MinorUnits; days: PurchaseDay[] };
    cashFlow: CashFlow;
    pendingTransfers: { incoming: PendingTransferGroup; outgoing: PendingTransferGroup };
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
