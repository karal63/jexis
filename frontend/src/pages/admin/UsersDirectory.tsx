import { Link } from "react-router-dom";
import { AdminTable } from "@/features/admin/AdminTable";
import { type AdminUser, roles } from "@/features/admin/user.types";
import { UserRoles, UserStatus } from "@/features/admin/user";
import { useI18n } from "@/shared/i18n/useI18n";

export default function UsersDirectory() {
    const { t, locale } = useI18n();
    const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });
    return (
        <section className="space-y-6">
            <div>
                <h1 className="font-display text-3xl font-bold tracking-tight">
                    {t("admin.users")}
                </h1>
                <p className="mt-2 text-sm text-muted-foreground">{t("admin.intro")}</p>
            </div>
            <AdminTable<AdminUser>
                endpoint="/admin/users"
                label={t("admin.users")}
                empty={t("admin.empty")}
                searchPlaceholder={t("admin.search")}
                defaultSort={{ sortBy: "createdAt", sortDirection: "desc" }}
                stackedOrder={["identity", "status", "email", "roles", "created"]}
                filters={[
                    {
                        name: "role",
                        label: t("admin.role"),
                        options: roles.map((value) => ({ value, label: t(`admin.${value}`) })),
                    },
                    {
                        name: "isActivated",
                        label: t("admin.activation"),
                        options: [
                            { value: "true", label: t("admin.active") },
                            { value: "false", label: t("admin.inactive") },
                        ],
                    },
                ]}
                columns={[
                    {
                        id: "identity",
                        label: t("admin.name"),
                        sortBy: "lastName",
                        render: (user) => (
                            <Link
                                to={user.id}
                                className="group inline-grid min-w-0 gap-1 rounded focus-visible:outline-ring"
                            >
                                <span className="font-semibold text-brand-leaf group-hover:underline">
                                    {user.firstName} {user.lastName}
                                </span>
                                <span className="text-xs wrap-anywhere text-muted-foreground">
                                    {user.publicId}
                                </span>
                            </Link>
                        ),
                    },
                    {
                        id: "email",
                        label: t("common.email"),
                        sortBy: "email",
                        render: (user) => <span className="wrap-anywhere">{user.email}</span>,
                    },
                    {
                        id: "roles",
                        label: t("admin.role"),
                        render: (user) => <UserRoles user={user} />,
                    },
                    {
                        id: "status",
                        label: t("admin.status"),
                        sortBy: "isActivated",
                        render: (user) => <UserStatus user={user} />,
                    },
                    {
                        id: "created",
                        label: t("admin.created"),
                        sortBy: "createdAt",
                        render: (user) => (
                            <time dateTime={user.createdAt} className="whitespace-nowrap">
                                {date.format(new Date(user.createdAt))}
                            </time>
                        ),
                    },
                ]}
            />
        </section>
    );
}
