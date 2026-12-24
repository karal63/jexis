import { ArrowLeft } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { AdminActions } from "@/features/admin/AdminActions";
import { Memberships } from "@/features/admin/Memberships";
import { useAdminAccess, useAdminRead } from "@/features/admin/access";
import type { AdminUser } from "@/features/admin/user.types";
import { UserRoles, UserStatus } from "@/features/admin/user";
import { getApiError } from "@/shared/api/apiError";
import { useI18n } from "@/shared/i18n/useI18n";
import { Button } from "@/shared/ui/button";

export default function UserDetails() {
    const { t, locale } = useI18n();
    const { can } = useAdminAccess();
    const { userId } = useParams();
    const {
        currentData: user,
        error,
        refetch,
        isFetching,
    } = useAdminRead<AdminUser>("/admin/users/" + encodeURIComponent(userId!));
    const format = (value: string | null) =>
        value
            ? new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(
                  new Date(value),
              )
            : "—";
    const missing = getApiError(error).status === 404;
    return (
        <section className="max-w-4xl space-y-6">
            <Link
                to="/admin/users"
                className="inline-flex items-center gap-2 text-sm font-semibold text-brand-leaf hover:underline"
            >
                <ArrowLeft size={16} aria-hidden="true" />
                {t("admin.back")}
            </Link>
            {isFetching && <p role="status">{t("route.loading")}</p>}
            {error != null && (
                <div className="space-y-3">
                    <p role="alert">
                        {missing ? t("admin.missing") : getApiError(error, t).message}
                    </p>
                    {!missing && (
                        <Button variant="secondary" onClick={refetch}>
                            {t("session.retry")}
                        </Button>
                    )}
                </div>
            )}
            {user && (
                <>
                    <header className="flex flex-wrap items-center gap-3">
                        <h1 className="font-display text-3xl font-bold tracking-tight wrap-anywhere">
                            {user.firstName} {user.lastName}
                        </h1>
                        <UserStatus user={user} />
                    </header>
                    <div className="rounded-xl border border-border bg-card">
                        <h2 className="border-b border-border px-6 py-4 font-semibold">
                            {t("admin.details")}
                        </h2>
                        <dl className="grid gap-6 p-6 text-sm sm:grid-cols-2">
                            {[
                                [t("admin.publicId"), user.publicId],
                                [t("admin.id"), user.id],
                                [t("common.email"), user.email],
                                [t("auth.phone"), user.phoneNumber ?? "—"],
                                [t("admin.role"), <UserRoles key="roles" user={user} />],
                                [
                                    t("admin.activation"),
                                    t(user.isActivated ? "admin.active" : "admin.inactive"),
                                ],
                                [t("admin.created"), format(user.createdAt)],
                                [t("admin.updated"), format(user.updatedAt)],
                                ...(user.isDeleted
                                    ? [[t("admin.deletedAt"), format(user.deletedAt)]]
                                    : []),
                            ].map(([label, value]) => (
                                <div key={String(label)}>
                                    <dt className="mb-1 text-xs font-medium text-muted-foreground">
                                        {label}
                                    </dt>
                                    <dd className="wrap-anywhere">{value}</dd>
                                </div>
                            ))}
                        </dl>
                    </div>
                    <AdminActions
                        key={user.id}
                        id={user.id}
                        target={user.firstName + " " + user.lastName + " · " + user.publicId}
                        endpoint={"/admin/users/" + user.id}
                        actions={
                            user.isDeleted || user.roles.some((role) => role !== "USER")
                                ? []
                                : user.suspended
                                  ? ["admin.users.reactivate"]
                                  : ["admin.sessions.revoke", "admin.users.suspend"]
                        }
                        refresh={refetch}
                    />
                    {can("admin.members.read") && can("admin.companies.read") && (
                        <section className="space-y-4">
                            <h2 className="font-semibold">{t("admin.memberships")}</h2>
                            <Memberships key={user.id} userId={user.id} />
                        </section>
                    )}
                </>
            )}
        </section>
    );
}
