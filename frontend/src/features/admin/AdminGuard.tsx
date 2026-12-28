import { useStaffRevocation } from "./useStaffRevocation";
import { useState } from "react";
import { Outlet } from "react-router-dom";
import { ShieldOff } from "lucide-react";
import { useLogoutMutation } from "@/features/auth";
import { getApiError } from "@/shared/api/apiError";
import { useI18n } from "@/shared/i18n/useI18n";
import { Button } from "@/shared/ui/button";
import { PageLoader } from "@/shared/ui/page-loader";
import { AdminAccess, useAdminAccess, useAdminPermissions, type AdminPermission } from "./access";

function AccessNotice({ error, retry }: { error?: unknown; retry?: () => void }) {
    const { t } = useI18n();
    const { code, status } = getApiError(error);
    const [logout, { isLoading, error: logoutError }] = useLogoutMutation();
    const setup = code === "ADMIN_2FA_SETUP_REQUIRED";
    const login = code === "ADMIN_2FA_LOGIN_REQUIRED";
    const failed = !!error && status !== 403;
    return (
        <main className="grid min-h-dvh place-content-center bg-background p-6 text-foreground">
            <section className="max-w-md space-y-4">
                <ShieldOff aria-hidden="true" className="text-muted-foreground" />
                <h1 className="font-display text-2xl font-bold">{t("admin.title")}</h1>
                <p role="alert">
                    {t(
                        setup
                            ? "admin.setup"
                            : login
                              ? "admin.login"
                              : failed
                                ? "admin.failed"
                                : "admin.denied",
                    )}
                </p>
                {logoutError && <p role="alert">{getApiError(logoutError, t).message}</p>}
                <div className="flex flex-wrap gap-2">
                    {(setup || login) && (
                        <Button to="/app/settings?tab=password">{t("mfa.title")}</Button>
                    )}
                    {login && (
                        <Button disabled={isLoading} onClick={() => void logout()}>
                            {t("home.signOut")}
                        </Button>
                    )}
                    {retry && (
                        <Button variant="secondary" onClick={retry}>
                            {t("session.retry")}
                        </Button>
                    )}
                    <Button variant="secondary" to="/app">
                        {t("admin.return")}
                    </Button>
                </div>
            </section>
        </main>
    );
}

export function RequireAdminPermission({ permission }: { permission: AdminPermission }) {
    return useAdminAccess().can(permission) ? <Outlet /> : <AccessNotice />;
}

export default function AdminGuard() {
    const { t } = useI18n();
    const { currentData, error, refetch, generation } = useAdminPermissions();
    const [denied, deny] = useState<unknown>();
    useStaffRevocation(!!currentData && !error && !denied, refetch);
    if (error || denied)
        return (
            <AccessNotice
                error={error ?? denied}
                retry={() => {
                    void refetch()
                        .unwrap()
                        .then(
                            () => deny(undefined),
                            () => {},
                        );
                }}
            />
        );
    if (!currentData) return <PageLoader label={t("route.loading")} />;
    const can = (permission: AdminPermission) => currentData.includes(permission);
    if (!can("admin.console.access")) return <AccessNotice />;
    return (
        <AdminAccess
            key={generation + ":" + [...currentData].sort().join(",")}
            value={{ can, deny }}
        >
            <Outlet />
        </AdminAccess>
    );
}
