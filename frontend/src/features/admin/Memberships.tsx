import { useRecordFormat } from "@/features/records/recordFormat";
import { AdminTable } from "./AdminTable";
import { type Company, secondaryStyle } from "./companyInfo";
import { CompanyLink, UserLink } from "./company";
import { UserStatus } from "./user";
import type { AdminUser } from "./user.types";

const roles = ["OWNER", "ADMIN", "MEMBER"] as const;
type Role = (typeof roles)[number];
type Member = {
    id: string;
    user: AdminUser;
    account: Company;
    role: Role;
    effectiveDisplayName: string;
};
type Invitation = {
    id: string;
    email: string;
    role: Role;
    status: "PENDING" | "ACCEPTED" | "EXPIRED" | "DECLINED" | "REVOKED";
    createdAt: string;
    expiresAt: string;
    capacityNotifiedAt: string | null;
    invitedBy: string;
    acceptedBy: string | null;
};

export function Memberships({
    userId,
    accountId,
}: { userId: string; accountId?: never } | { accountId: string; userId?: never }) {
    const { t } = useRecordFormat();
    return (
        <AdminTable<Member>
            local
            endpoint="/admin/members"
            scope={userId ? { userId } : { accountId: accountId! }}
            label={t(userId ? "admin.memberships" : "team.members")}
            empty={t(userId ? "admin.emptyMemberships" : "team.empty")}
            searchPlaceholder={userId ? undefined : t("admin.memberSearch")}
            filters={
                userId
                    ? []
                    : [
                          {
                              name: "role",
                              label: t("team.role"),
                              options: roles.map((value) => ({
                                  value,
                                  label: t(`team.role.${value}`),
                              })),
                          },
                      ]
            }
            defaultSort={{ sortBy: "role", sortDirection: "desc" }}
            stackedOrder={["identity", "role", "membership", "status"]}
            columns={[
                {
                    id: "identity",
                    label: t(userId ? "audit.resource.ACCOUNT" : "team.members"),
                    sortBy: userId ? undefined : "lastName",
                    render: (m) =>
                        userId ? (
                            <CompanyLink company={m.account} />
                        ) : (
                            <>
                                <UserLink id={m.user.id} name={m.effectiveDisplayName} />
                                <span className={secondaryStyle}>
                                    {m.user.publicId} · {m.user.email}
                                </span>
                                <span className={secondaryStyle}>
                                    {t("admin.id")} · {m.user.id}
                                </span>
                            </>
                        ),
                },
                {
                    id: "role",
                    label: t("team.role"),
                    sortBy: "role",
                    render: (m) => t(`team.role.${m.role}`),
                },
                {
                    id: "membership",
                    label: t("admin.membershipId"),
                    render: (m) => <span className="text-xs wrap-anywhere">{m.id}</span>,
                },
                {
                    id: "status",
                    label: t(userId ? "team.displayName" : "admin.activation"),
                    render: (m) => (userId ? m.effectiveDisplayName : <UserStatus user={m.user} />),
                },
            ]}
        />
    );
}

export function Invitations({ accountId }: { accountId: string }) {
    const { t, date } = useRecordFormat();
    return (
        <AdminTable<Invitation>
            local
            endpoint={`/admin/accounts/${accountId}/invitations`}
            label={t("invite.title")}
            empty={t("invite.empty")}
            searchPlaceholder={t("invite.search")}
            defaultSort={{ sortBy: "createdAt", sortDirection: "desc" }}
            stackedOrder={["email", "role", "status", "created", "sender"]}
            columns={[
                {
                    id: "email",
                    label: t("common.email"),
                    render: (i) => (
                        <>
                            <span className="wrap-anywhere">{i.email}</span>
                            <span className={secondaryStyle}>{i.id}</span>
                        </>
                    ),
                },
                { id: "role", label: t("team.role"), render: (i) => t(`team.role.${i.role}`) },
                {
                    id: "status",
                    label: t("admin.status"),
                    render: (i) => (
                        <>
                            {t(`invite.status.${i.status}`)}
                            {i.capacityNotifiedAt && (
                                <span className={secondaryStyle}>
                                    {t("admin.blockedAt", { date: date(i.capacityNotifiedAt) })}
                                </span>
                            )}
                            {i.acceptedBy && (
                                <span className={secondaryStyle}>
                                    <UserLink id={i.acceptedBy} />
                                </span>
                            )}
                        </>
                    ),
                },
                {
                    id: "sender",
                    label: t("admin.invitedBy"),
                    render: (i) => <UserLink id={i.invitedBy} />,
                },
                {
                    id: "created",
                    label: t("admin.created"),
                    render: (i) => (
                        <>
                            {date(i.createdAt)}
                            {i.status === "PENDING" && (
                                <span className={secondaryStyle}>
                                    {t("invite.expires", { date: date(i.expiresAt) })}
                                </span>
                            )}
                        </>
                    ),
                },
            ]}
        />
    );
}
