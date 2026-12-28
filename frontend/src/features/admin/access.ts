import { createContext, useContext, useEffect, useState } from "react";
import { useStore } from "react-redux";
import { baseApi, requestOutsideCache } from "@/shared/api/baseApi";
import { getApiError } from "@/shared/api/apiError";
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

// Sensitive arguments and rows live only inside the mounted, session-scoped page.
// Use the app's RTK base query for refresh and step-up without retaining records in Redux.
export function useAdminRead<T>(url: string, search?: string, pollMs?: number) {
    const store = useStore();
    const { deny } = useAdminAccess();
    const [attempt, retry] = useState(0);
    const [poll, refresh] = useState(0);
    const key = JSON.stringify([url, search, attempt]);
    const [result, setResult] = useState<{ key: string; data?: T; error?: unknown }>();
    useEffect(() => {
        const controller = new AbortController();
        const headers = search ? { "X-Jexis-Search": encodeURIComponent(search) } : undefined;
        void requestOutsideCache<T>({ url, headers, cache: "no-store" }, store, controller).then(
            (data) => {
                if (!controller.signal.aborted) setResult({ key, data });
            },
            (error) => {
                if (controller.signal.aborted) return;
                const { status, code } = getApiError(error);
                if (status === 403 && code !== "MFA_CANCELLED") deny(error);
                else setResult({ key, error });
            },
        );
        return () => controller.abort();
    }, [store, url, search, key, deny, poll]);
    // Wait for settlement before scheduling the next read. Keep the current
    // snapshot visible during automatic refreshes of the same URL.
    useEffect(() => {
        if (!pollMs || result?.key !== key) return;
        const timer = window.setTimeout(() => refresh((n) => n + 1), pollMs);
        return () => window.clearTimeout(timer);
    }, [result, pollMs, key]);
    const current = result?.key === key ? result : undefined;
    return {
        currentData: current?.data,
        error: current?.error,
        isFetching: !current,
        refetch: () => retry((n) => n + 1),
    };
}
