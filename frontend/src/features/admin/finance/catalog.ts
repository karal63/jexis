import {
    Activity,
    ArrowLeftRight,
    BadgeAlert,
    BookOpenCheck,
    CircleDollarSign,
    CreditCard,
    IdCard,
    Landmark,
    ListChecks,
    ShieldCheck,
    Wallet,
} from "lucide-react";
import type { AdminPermission } from "../access";
import type { TranslationKey } from "@/shared/i18n/en";
import type { Company } from "../companyInfo";
import type { AdminUser } from "../user.types";

export const catalog = {
    "action-required": {
        permission: "admin.action-required.read",
        label: "admin.stripe.ACTION_REQUIRED",
        icon: ListChecks,
    },
    reconciliation: {
        permission: "admin.reconciliation.read",
        label: "finance.reconciliation",
        icon: BookOpenCheck,
    },
    wallets: { permission: "admin.wallets.read", label: "admin.WALLETS", icon: Wallet },
    "external-accounts": {
        permission: "admin.external-accounts.read",
        label: "accounts.navBankAccounts",
        icon: Landmark,
    },
    cards: { permission: "admin.cards.read", label: "admin.CARDS", icon: CreditCard },
    "card-holders": {
        permission: "admin.cardholders.read",
        label: "admin.CARDHOLDERS",
        icon: IdCard,
    },
    transactions: {
        permission: "admin.transactions.read",
        label: "team.records.transactions",
        icon: CircleDollarSign,
    },
    authorizations: {
        permission: "admin.authorizations.read",
        label: "team.records.authorizations",
        icon: ShieldCheck,
    },
    transfers: {
        permission: "admin.transfers.read",
        label: "finance.transfers",
        icon: ArrowLeftRight,
    },
    disputes: {
        permission: "admin.disputes.read",
        label: "team.records.disputes",
        icon: BadgeAlert,
    },
    "financial-activity": {
        permission: "admin.financial-activity.read",
        label: "finance.activity",
        icon: Activity,
    },
} as const satisfies Record<
    string,
    { permission: AdminPermission; label: TranslationKey; icon: typeof Wallet }
>;
export type Section = keyof typeof catalog;
export type Directory = Exclude<
    Section,
    "action-required" | "reconciliation" | "financial-activity"
>;
export const sections = Object.keys(catalog) as Section[];
export type Scope = Record<string, string>;

type Base = {
    id: string;
    createdAt: string;
    updatedAt?: string;
    deletedAt?: string;
    isDeleted?: boolean;
};
type WalletRecord = Base & {
    account: Company;
    name: string;
    availableBalance: number;
    currency: string;
    stripeFinancialAccountId: string;
};
type Holder = Base & {
    account: Company;
    name: string;
    user: AdminUser;
    status: string;
    stripeCardHolderId: string;
};
type Card = Base & {
    treasuryAccount: WalletRecord;
    cardHolder: Holder;
    brand: string;
    last4: string;
    type: string;
    stripeCardId: string;
    status: string;
};
type Movement = Base & {
    wallet: WalletRecord;
    card?: Card;
    authorizationId?: string;
    merchantName?: string;
    type: string;
    status: string;
};

// The existing directories place the company and related records at different levels.
export type FinanceRow = Base & {
    account?: Company;
    accountId?: string;
    user?: AdminUser;
    name?: string;
    status?: string;
    type?: string;
    amount?: number;
    currency?: string;
    availableBalance?: number;
    wallet?: WalletRecord;
    treasuryAccount?: WalletRecord;
    cardHolder?: Holder;
    card?: Card;
    transaction?: Movement;
    authorizationId?: string;
    approved?: boolean;
    declineReason?: string;
    merchantName?: string;
    merchantCategory?: string;
    merchantCity?: string;
    merchantCountry?: string;
    merchantAmount?: number;
    merchantCurrency?: string;
    direction?: string;
    paymentMethod?: string;
    bankName?: string;
    bankAccountLast4?: string;
    last4?: string;
    country?: string;
    isDefault?: boolean;
    brand?: string;
    expYear?: number;
    spendingLimits?: { amount: number; interval: string }[];
    replacementPending?: boolean;
    replacementReason?: string;
    replacementCardId?: string;
    reason?: string;
    fundsStatus?: string;
    resolvedAt?: string;
    expectedArrivalDate?: string;
    stripeCreatedAt?: string;
    stripeTransactionId?: string;
    stripeObjectId?: string;
    stripeAuthorizationId?: string;
    stripeDisputeId?: string;
    stripeCardId?: string;
    stripeCardHolderId?: string;
    stripeFinancialAccountId?: string;
    stripeExternalAccountId?: string;
    walletId?: string;
    walletName?: string;
    commandId?: string;
    externalAccountId?: string;
    transactionId?: string;
    stripeTransferId?: string;
    stripeAccountId?: string;
    financialAccountId?: string;
    destinationId?: string;
    requestedAmount?: number;
    requestedCurrency?: string;
    cutoffAt?: string;
    mismatch?: boolean;
    reconcile?: boolean;
};

export function related(row: FinanceRow) {
    const wallet = row.wallet ?? row.treasuryAccount;
    const company = row.account ?? wallet?.account;
    const accountId = company?.id ?? row.accountId;
    const card = row.card ?? row.transaction?.card;
    const merchant = row.merchantName ?? row.transaction?.merchantName;
    const authorizationId = row.authorizationId ?? row.transaction?.authorizationId;
    return { wallet, company, accountId, card, merchant, authorizationId };
}

export function timelineScope(section: Directory, row: FinanceRow): Scope {
    const { authorizationId } = related(row);
    switch (section) {
        case "wallets":
            return { walletId: row.id };
        case "cards":
            return { cardId: row.id };
        case "authorizations":
            return { authorizationId: row.id };
        case "transactions":
        case "disputes":
            return authorizationId
                ? { authorizationId }
                : { transactionId: row.transaction?.id ?? row.id };
        case "transfers":
            return row.commandId ? { commandId: row.commandId } : { transactionId: row.id };
        default:
            return { recordId: row.id };
    }
}

export function localTime(time?: string) {
    return time && !/(Z|[+-]\d\d:\d\d)$/.test(time) ? time + "Z" : time;
}
