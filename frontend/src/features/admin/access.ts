import { createContext, useContext } from "react";
import { baseApi } from "@/shared/api/baseApi";
import { usePrivateRead } from "@/shared/api/usePrivateRead";
import { useAppSelector } from "@/app/hooks";

export type AdminPermission =
    | "admin.console.access"
    | "admin.analytics.read"
    | "admin.operations.read"
    | "admin.actions.read"
    | "admin.sessions.revoke"
    | "admin.users.suspend"
    | "admin.users.reactivate"
    | "admin.cards.freeze"
    | "admin.users.read"
    | "admin.users.create"
    | "admin.users.edit"
    | "admin.users.delete"
    | "admin.users.password"
    | "admin.tickets.queue"
    | "admin.tickets.read"
    | "admin.tickets.claim"
    | "admin.tickets.reply"
    | "admin.tickets.status"
    | "admin.staff.read"
    | "admin.staff.history.read"
    | "admin.staff.manage"
    | "admin.companies.read"
    | "admin.companies.history.read"
    | "admin.members.read"
    | "admin.cards.read"
    | "admin.cardholders.read"
    | "admin.wallets.read"
    | "admin.external-accounts.read"
    | "admin.transactions.read"
    | "admin.authorizations.read"
    | "admin.transfers.read"
    | "admin.financial-activity.read"
    | "admin.action-required.read"
    | "admin.reconciliation.read"
    | "admin.disputes.read"
    | "admin.disputes.submit"
    | "admin.invoices.retry"
    | "admin.subscriptions.write"
    | "admin.invoices.read"
    | "admin.subscriptions.read"
    | "admin.plans.read"
    | "admin.plans.write"
    | "admin.entitlements.read"
    | "admin.entitlements.write";

const adminApi = baseApi.injectEndpoints({
    endpoints: (builder) => ({
        adminPermissions: builder.query<AdminPermission[], number>({
            query: () => ({ url: "/admin/permissions", cache: "no-store" }),
            keepUnusedDataFor: 0,
        }),
    }),
});

export function useAdminPermissions() {
    const generation = useAppSelector((state) => state.session.generation);
    const query = adminApi.useAdminPermissionsQuery(generation, {
        refetchOnMountOrArgChange: true,
        refetchOnFocus: true,
        refetchOnReconnect: true,
        pollingInterval: 60_000,
        skipPollingIfUnfocused: true,
    });
    return { ...query, generation };
}

export const AdminAccess = createContext<{
    can: (permission: AdminPermission) => boolean;
    deny: (error: unknown) => void;
} | null>(null);

export function useAdminAccess() {
    const access = useContext(AdminAccess);
    if (!access) throw new Error("Missing admin permission guard");
    return access;
}

export function useAdminRead<T>(url: string, search?: string, pollMs?: number) {
    return usePrivateRead<T>(url, search, pollMs, useAdminAccess().deny);
}
