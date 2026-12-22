import { useState } from "react";
import { Link, useLocation, useParams, useNavigate } from "react-router-dom";
import { InvitationHistory } from "@/features/invitations/InvitationHistory";
import { useAccountPermissions } from "@/features/accounts";
import { useI18n } from "@/shared/i18n/useI18n";
import { Button } from "@/shared/ui/button";
import { ServerList } from "@/shared/ui/server-list";
import { useServerList, type ListColumn } from "@/shared/lib/useServerList";
import {
    MemberActionDialog,
    MemberActionIcon,
    type MemberAction,
} from "@/features/members/MemberActionDialog";
import { MemberActionsMenu } from "@/features/members/MemberActionsMenu";
import { MemberTwoFactorBadge } from "@/features/members/MemberTwoFactorBadge";
import { memberRoles, roleLabel } from "@/features/members/memberRoles";
import { useAccountMembersQuery, type Member } from "@/features/members/membersApi";

export default function MembersPage() {
    const { t } = useI18n();
    const { accountId = "" } = useParams();
    const location = useLocation();
    const invitations = new URLSearchParams(location.search).get("tab") === "invitations";
    const navigate = useNavigate();
    const { can } = useAccountPermissions(accountId);
    const [action, setAction] = useState<MemberAction | null>(null);

    const columns: ListColumn<Member>[] = [
        {
            id: "name",
            label: t("team.displayName"),
            sortBy: "name",
            render: (member) => (
                <Link
                    to={member.id}
                    state={{ directorySearch: location.search }}
                    className="font-semibold text-brand-leaf underline-offset-4 hover:underline focus-visible:outline-ring"
                >
                    {member.effectiveDisplayName || member.user.email}
                </Link>
            ),
        },
        {
            id: "email",
            label: t("common.email"),
            sortBy: "email",
            render: (member) => member.user.email,
        },
        {
            id: "role",
            label: t("team.role"),
            sortBy: "role",
            render: (member) => (
                <span className="inline-flex rounded-md bg-accent px-2 py-1 text-xs font-medium text-accent-foreground">
                    {roleLabel(t, member.role)}
                </span>
            ),
        },
        {
            id: "twoFactorEnabled",
            label: "2FA",
            render: (member) =>
                member.twoFactorEnabled == null ? (
                    "—"
                ) : (
                    <MemberTwoFactorBadge enabled={member.twoFactorEnabled} />
                ),
        },
        {
            id: "actions",
            label: t("team.actions"),
            render: (member) => (
                <MemberActionsMenu
                    member={member}
                    canEditRole={can("account.members.roles.edit")}
                    onSelect={setAction}
                />
            ),
        },
    ];
    const filters = [
        {
            name: "role",
            label: t("team.role"),
            options: memberRoles.map((value) => ({ value, label: roleLabel(t, value) })),
        },
    ];
    const list = useServerList({
        columns,
        filters,
        defaultSort: { sortBy: "name", sortDirection: "asc" },
    });
    const result = useAccountMembersQuery(
        { accountId, params: list.query },
        { refetchOnMountOrArgChange: true, skip: invitations },
    );

    return (
        <section className="space-y-5">
            <header className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="font-display text-2xl font-bold tracking-tight">
                    {t(invitations ? "invite.title" : "team.members")}
                </h1>
                <Button size="small" onClick={() => setAction({ type: "add" })}>
                    <MemberActionIcon type="add" />
                    {t("team.action.add")}
                </Button>
            </header>
            <nav className="flex gap-6 border-b text-sm font-medium">
                {(["members", "invitations"] as const).map((tab) => {
                    const active = invitations === (tab === "invitations");
                    return (
                        <Link
                            key={tab}
                            to={tab === "invitations" ? "?tab=invitations" : "."}
                            aria-current={active ? "page" : undefined}
                            className={`border-b-2 pb-3 ${active ? "border-brand-leaf text-brand-leaf" : "border-transparent text-muted-foreground hover:text-foreground"}`}
                        >
                            {t(tab === "members" ? "team.members" : "invite.title")}
                        </Link>
                    );
                })}
            </nav>
            {invitations ? (
                <InvitationHistory
                    accountId={accountId}
                    owner={can("account.members.roles.edit")}
                    inviteAgain={(defaults) => setAction({ type: "add", defaults })}
                />
            ) : (
                <ServerList
                    label={t("team.members")}
                    columns={columns}
                    filters={filters}
                    state={list}
                    result={result}
                    searchPlaceholder={t("team.search")}
                    empty={t("team.empty")}
                />
            )}
            {action && (
                <MemberActionDialog
                    accountId={accountId}
                    action={action}
                    canInviteAdmin={can("account.members.roles.edit")}
                    onSuccess={
                        action.type === "add" ? () => navigate("?tab=invitations") : undefined
                    }
                    onClose={() => setAction(null)}
                />
            )}
        </section>
    );
}
