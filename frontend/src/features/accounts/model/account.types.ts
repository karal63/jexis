export type AccountPermission =
    | "account.settings.manage"
    | "account.subscription.manage"
    | "account.onboarding.manage"
    | "account.delete"
    | "account.audit.view"
    | "account.members.manage"
    | "account.members.roles.edit"
    | "account.wallets.view"
    | "account.authorizations.view"
    | "account.wallets.manage"
    | "account.cardholders.manage"
    | "account.cards.manage";

export interface Account {
    id: string;
    firstName: string | null;
    lastName: string | null;
    city: string | null;
    country: string | null;
    line1: string | null;
    line2: string | null;
    postalCode: string | null;
    state: string | null;
    phone: string | null;
    email: string | null;
    connectAccountId: string;
    owner: { id: string };
    createdAt: Date;
    updatedAt: Date;
}

export interface AccountOnboarding {
    status: "NOT_STARTED" | "ACTION_REQUIRED" | "PENDING_VERIFICATION" | "COMPLETED" | "RESTRICTED";
    canOnboard: boolean;
    canDelete: boolean;
    externalAccountRequired: boolean;
    url: string | null;
}

export interface AccountPage {
    items: Account[];
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
}

export interface LinkedBankAccount {
    id: string;
    institutionName: string | null;
    displayName: string | null;
    last4: string | null;
    status: string | null;
}
