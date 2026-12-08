import { useState, type ReactNode } from "react";
import { Navigate, Outlet, useParams } from "react-router-dom";
import { useAccountPermissions } from "../model/useAccountPermissions";
import type { AccountPermission } from "../model/account.types";
import { PageLoader } from "@/shared/ui/page-loader";
import { Button } from "@/shared/ui/button";
import { getApiError } from "@/shared/api/apiError";
import { useI18n } from "@/shared/i18n/useI18n";

export function AccountMembershipBoundary({ children }: { children?: ReactNode }) {
    const { accountId = "" } = useParams();
    return (
        <AccountMembership key={accountId} accountId={accountId}>
            {children}
        </AccountMembership>
    );
}

function AccountMembership({ accountId, children }: { accountId: string; children?: ReactNode }) {
    const access = useAccountPermissions(accountId, true);
    const [initialRequestId] = useState(access.isFetching ? undefined : access.requestId);
    const [verifiedEntry, setVerifiedEntry] = useState(false);
    if (
        !verifiedEntry &&
        access.ready &&
        !access.isFetching &&
        (initialRequestId === undefined || access.requestId !== initialRequestId)
    ) {
        setVerifiedEntry(true);
    }
    const { t } = useI18n();
    if (!accountId || access.denied) return <Navigate to="/app/accounts" replace />;
    if (access.error)
        return (
            <div className="p-6">
                <p role="alert">{getApiError(access.error, t).message}</p>
                <Button onClick={() => void access.refetch()}>{t("accounts.retry")}</Button>
            </div>
        );
    // Keep mounted pages during background revalidation; an unchanged grant must not
    // restart failed requests or interrupt forms. Every new account entry waits for a fresh result.
    return verifiedEntry && access.ready ? (
        (children ?? <Outlet />)
    ) : (
        <PageLoader label={t("accounts.loadingAccount")} />
    );
}

export function PermissionGate({
    accountId,
    permission,
    children,
}: {
    accountId: string;
    permission: AccountPermission;
    children: ReactNode;
}) {
    const { can } = useAccountPermissions(accountId);
    return can(permission) ? children : null;
}

export function RequireAccountPermission({ permission }: { permission: AccountPermission }) {
    const { accountId = "" } = useParams();
    const access = useAccountPermissions(accountId);
    const { t } = useI18n();
    if (!access.ready) return <PageLoader label={t("accounts.loadingAccount")} />;
    return access.can(permission) ? (
        <Outlet />
    ) : (
        <Navigate to={`/app/accounts/${accountId}`} replace />
    );
}
