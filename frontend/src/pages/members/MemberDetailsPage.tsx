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
import { RecordHeader } from "@/shared/ui/record-header";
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
                    <RecordHeader
                        title={member.effectiveDisplayName || member.user.email}
                        subtitle={`${member.user.email} · ${roleLabel(t, member.role)}`}
                        actions={[
                            {
                                label: t("team.action.name"),
                                icon: <MemberActionIcon type="name" />,
                                onSelect: () => setAction({ type: "name", member }),
                            },
                            !isOwner &&
                                can("account.members.roles.edit") && {
                                    label: t("team.action.role"),
                                    icon: <MemberActionIcon type="role" />,
                                    variant: "inverse",
                                    className: "text-brand-leaf",
                                    onSelect: () => setAction({ type: "role", member }),
                                },
                            !isOwner && {
                                label: t("team.action.remove"),
                                icon: <MemberActionIcon type="remove" />,
                                destructive: true,
                                className: "bg-danger-bg hover:border-danger hover:bg-danger-bg",
                                onSelect: () => setAction({ type: "remove", member }),
                            },
                        ]}
                    />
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
