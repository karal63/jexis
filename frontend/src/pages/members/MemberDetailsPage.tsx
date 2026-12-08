import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import {
    MemberActionDialog,
    MemberActionIcon,
    type MemberAction,
} from "@/features/members/MemberActionDialog";
import { roleLabel } from "@/features/members/memberRoles";
import { useAccountMemberQuery } from "@/features/members/membersApi";
import { useAccountPermissions } from "@/features/accounts";
import { getApiError } from "@/shared/api/apiError";
import { useI18n } from "@/shared/i18n/useI18n";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { MemberRecords } from "@/features/records/FinancialRecords";

const resourceNames = ["cards", "transactions", "authorizations", "disputes"] as const;

export default function MemberDetailsPage() {
    const { accountId = "", memberId = "", resource } = useParams();
    return (
        <MemberDetails
            key={`${accountId}/${memberId}`}
            accountId={accountId}
            memberId={memberId}
            resource={resource}
        />
    );
}

function MemberDetails({
    accountId,
    memberId,
    resource,
}: {
    accountId: string;
    memberId: string;
    resource?: string;
}) {
    const { t } = useI18n();
    const { state } = useLocation();
    const navigate = useNavigate();
    const { can } = useAccountPermissions(accountId);
    const [action, setAction] = useState<MemberAction | null>(null);
    const memberKey = { accountId, memberId };
    const {
        currentData: member,
        error,
        refetch,
    } = useAccountMemberQuery(memberKey, { refetchOnMountOrArgChange: true });
    const active = resourceNames.find((name) => name === resource) ?? "cards";
    const directorySearch =
        typeof state?.directorySearch === "string" && state.directorySearch.startsWith("?")
            ? state.directorySearch
            : "";
    const directory = { pathname: `/app/accounts/${accountId}/members`, search: directorySearch };
    const detailsPath = `${directory.pathname}/${memberId}`;
    const isOwner = member?.account.owner.id === member?.user.id;

    if (resource && !resourceNames.some((name) => name === resource)) {
        return <Navigate to={detailsPath} state={{ directorySearch }} replace />;
    }

    return (
        <section className="space-y-5">
            <Link
                to={directory}
                className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-ring"
            >
                <ArrowLeft aria-hidden="true" size={16} /> {t("team.back")}
            </Link>
            {error ? (
                <div className="space-y-3">
                    <p role="alert">{getApiError(error, t).message}</p>
                    <Button variant="secondary" onClick={() => void refetch()}>
                        {t("accounts.retry")}
                    </Button>
                </div>
            ) : member ? (
                <>
                    <header className="flex flex-wrap items-start justify-between gap-4">
                        <div className="min-w-0">
                            <h1 className="font-display text-2xl font-bold tracking-tight break-words">
                                {member.effectiveDisplayName || member.user.email}
                            </h1>
                            <p className="mt-1 text-sm break-words text-muted-foreground">
                                {member.user.email} · {roleLabel(t, member.role)}
                            </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            <Button
                                size="small"
                                variant="secondary"
                                onClick={() => setAction({ type: "name", member })}
                            >
                                <MemberActionIcon type="name" />
                                {t("team.action.name")}
                            </Button>
                            {!isOwner && can("account.members.roles.edit") && (
                                <Button
                                    size="small"
                                    variant="inverse"
                                    className="text-brand-leaf"
                                    onClick={() => setAction({ type: "role", member })}
                                >
                                    <MemberActionIcon type="role" />
                                    {t("team.action.role")}
                                </Button>
                            )}
                            {!isOwner && (
                                <Button
                                    size="small"
                                    variant="secondary"
                                    className="border-danger-line bg-danger-bg text-danger hover:border-danger hover:bg-danger-bg"
                                    onClick={() => setAction({ type: "remove", member })}
                                >
                                    <MemberActionIcon type="remove" />
                                    {t("team.action.remove")}
                                </Button>
                            )}
                        </div>
                    </header>
                    <nav
                        aria-label={t("team.records")}
                        className="flex gap-4 overflow-x-auto border-b border-border"
                    >
                        {resourceNames.map((name) => (
                            <Link
                                key={name}
                                to={name === "cards" ? detailsPath : `${detailsPath}/${name}`}
                                aria-current={name === active ? "page" : undefined}
                                state={{ directorySearch }}
                                className={cn(
                                    "whitespace-nowrap border-b-2 px-1 py-2.5 text-sm font-semibold focus-visible:outline-ring",
                                    active === name
                                        ? "border-brand-leaf text-brand-leaf"
                                        : "border-transparent text-muted-foreground hover:text-foreground",
                                )}
                            >
                                {t(`team.records.${name}`)}
                            </Link>
                        ))}
                    </nav>
                    <MemberRecords resource={active} member={memberKey} />
                    {action && (
                        <MemberActionDialog
                            accountId={accountId}
                            action={action}
                            onClose={() => setAction(null)}
                            onSuccess={
                                action.type === "remove"
                                    ? () => navigate(directory, { replace: true })
                                    : undefined
                            }
                        />
                    )}
                </>
            ) : (
                <p role="status" className="text-sm text-muted-foreground">
                    {t("route.loading")}
                </p>
            )}
        </section>
    );
}
