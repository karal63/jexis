import { ArrowLeft, Crown, ShieldCheck, UserRound } from "lucide-react";
import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import {
    MemberActionDialog,
    MemberActionIcon,
    type MemberAction,
} from "@/features/members/MemberActionDialog";
import { MemberOverview } from "@/features/members/MemberOverview";
import { roleLabel } from "@/features/members/memberRoles";
import { useAccountMemberQuery } from "@/features/members/membersApi";
import { useAccountPermissions } from "@/features/accounts";
import { getApiError } from "@/shared/api/apiError";
import { useI18n } from "@/shared/i18n/useI18n";
import { PaymentBadge } from "@/features/records/PaymentReceipt";
import { RecordTabs } from "@/shared/ui/record-tabs";
import { Button } from "@/shared/ui/button";
import { RecordAvatar, RecordHeader } from "@/shared/ui/record-header";
import { MemberRecords } from "@/features/records/FinancialRecords";

const resourceNames = ["cards", "transactions", "authorizations", "disputes"] as const;

const roleIcons = { OWNER: Crown, ADMIN: ShieldCheck, MEMBER: UserRound };
const cardListParams = [
    "page",
    "pageSize",
    "sortBy",
    "sortDirection",
    "search",
    "status",
    "brand",
    "type",
];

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
    const { state, search } = useLocation();
    const navigate = useNavigate();
    const { can } = useAccountPermissions(accountId);
    const [action, setAction] = useState<MemberAction | null>(null);
    const memberKey = { accountId, memberId };
    const {
        currentData: member,
        error,
        refetch,
    } = useAccountMemberQuery(memberKey, { refetchOnMountOrArgChange: true });
    const active = resourceNames.find((name) => name === resource);
    const directorySearch =
        typeof state?.directorySearch === "string" && state.directorySearch.startsWith("?")
            ? state.directorySearch
            : "";
    const directory = { pathname: `/app/accounts/${accountId}/members`, search: directorySearch };
    const detailsPath = `${directory.pathname}/${memberId}`;
    const isOwner = member?.account.owner.id === member?.user.id;

    // Bookmarked card filters used to live at the member root.
    if (!resource && search) {
        const params = new URLSearchParams(search);
        if (cardListParams.some((key) => params.has(key))) {
            return (
                <Navigate to={{ pathname: `${detailsPath}/cards`, search }} state={state} replace />
            );
        }
    }
    if (resource && !active) {
        return <Navigate to={detailsPath} state={{ directorySearch }} replace />;
    }

    return (
        <section className="@container mx-auto max-w-5xl space-y-5">
            <Link
                to={directory}
                className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-ring"
            >
                <ArrowLeft aria-hidden="true" size={16} /> {t("team.back")}
            </Link>
            {error ? (
                <div className="flex flex-wrap items-center gap-3">
                    <p role="alert" className="text-sm text-danger">
                        {getApiError(error, t).message}
                    </p>
                    <Button variant="secondary" size="small" onClick={() => void refetch()}>
                        {t("accounts.retry")}
                    </Button>
                </div>
            ) : member ? (
                <>
                    <RecordHeader
                        title={member.effectiveDisplayName || member.user.email}
                        avatar={<RecordAvatar user={member.user} />}
                        badge={
                            <PaymentBadge icon={roleIcons[member.role]} tone="success">
                                {roleLabel(t, member.role)}
                            </PaymentBadge>
                        }
                        actions={[
                            {
                                label: t("team.action.name"),
                                variant: "primary",
                                icon: <MemberActionIcon type="name" />,
                                onSelect: () => setAction({ type: "name", member }),
                            },
                            !isOwner &&
                                can("account.members.roles.edit") && {
                                    label: t("team.action.role"),
                                    icon: <MemberActionIcon type="role" />,
                                    onSelect: () => setAction({ type: "role", member }),
                                },
                            !isOwner && {
                                label: t("team.action.remove"),
                                icon: <MemberActionIcon type="remove" />,
                                destructive: true,
                                overflow: true,
                                onSelect: () => setAction({ type: "remove", member }),
                            },
                        ]}
                    />
                    <RecordTabs
                        compactOnMobile
                        label={t("team.records")}
                        active={active ?? "overview"}
                        state={{ directorySearch }}
                        tabs={[
                            {
                                id: "overview",
                                label: (
                                    <>
                                        <UserRound
                                            size={16}
                                            aria-hidden="true"
                                            className="min-[365px]:hidden"
                                        />
                                        <span className="max-[365px]:sr-only">
                                            {t("accounts.overview")}
                                        </span>
                                    </>
                                ),
                                to: detailsPath,
                            },
                            ...resourceNames.map((name) => ({
                                id: name,
                                label: t(`team.records.${name}`),
                                to: `${detailsPath}/${name}`,
                            })),
                        ]}
                    />
                    {active ? (
                        <MemberRecords resource={active} member={memberKey} />
                    ) : (
                        <MemberOverview member={member} />
                    )}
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
