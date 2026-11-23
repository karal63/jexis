import { UserRoundPlus } from "lucide-react";
import { useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { useI18n } from "@/shared/i18n/useI18n";
import { Button } from "@/shared/ui/button";
import { ServerList } from "@/shared/ui/server-list";
import { useServerList, type ListColumn } from "@/shared/lib/useServerList";
import { MemberActionDialog } from "@/features/members/MemberActionDialog";
import { memberRoles, roleLabel } from "@/features/members/memberRoles";
import { useAccountMembersQuery, type Member } from "@/features/members/membersApi";

export default function MembersPage() {
    const { t } = useI18n();
    const { accountId = "" } = useParams();
    const location = useLocation();
    const [adding, setAdding] = useState(false);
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
        { refetchOnMountOrArgChange: true },
    );

    return (
        <section className="space-y-5">
            <header className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="font-display text-2xl font-bold tracking-tight">
                    {t("team.members")}
                </h1>
                <Button onClick={() => setAdding(true)}>
                    <UserRoundPlus size={17} aria-hidden="true" /> {t("team.action.add")}
                </Button>
            </header>
            <ServerList
                label={t("team.members")}
                columns={columns}
                filters={filters}
                state={list}
                result={result}
                searchPlaceholder={t("team.search")}
                empty={t("team.empty")}
            />
            {adding && (
                <MemberActionDialog
                    accountId={accountId}
                    action={{ type: "add" }}
                    onClose={() => setAdding(false)}
                />
            )}
        </section>
    );
}
