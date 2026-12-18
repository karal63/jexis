import { ArrowLeft, CircleCheck, CirclePause, Pencil, UserRoundMinus } from "lucide-react";
import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams, type To } from "react-router-dom";
import { useAccountPermissions } from "@/features/accounts";
import { CardholderOverview } from "@/features/cardholders/CardholderOverview";
import { PaymentBadge } from "@/features/records/PaymentReceipt";
import { CardsTable } from "@/features/cards/CardsTable";
import { CardholderActionDialog } from "@/features/cardholders/CardholderActionDialog";
import {
    cardholderDetailsPath,
    cardholderName,
    cardholderStatusLabel,
    cardholdersDirectory,
} from "@/features/cardholders/cardholderLabels";
import { useAccountCardholderQuery, type Cardholder } from "@/features/cardholders/cardholdersApi";
import { useMemberReturn } from "@/features/members/useMemberReturn";
import { getApiError } from "@/shared/api/apiError";
import { useI18n } from "@/shared/i18n/useI18n";
import { Button } from "@/shared/ui/button";
import { RecordHeader } from "@/shared/ui/record-header";
import { RecordTabs } from "@/shared/ui/record-tabs";

function CardholderRecord({
    cardholder,
    accountId,
    walletId,
    resource,
    tabs,
    backTo,
    backState,
}: {
    cardholder: Cardholder;
    accountId: string;
    walletId?: string;
    resource?: "cards";
    tabs: { id: string; label: string; to: To }[];
    backTo: To;
    backState?: unknown;
}) {
    const { t, locale } = useI18n();
    const navigate = useNavigate();
    const { state: detailsState } = useLocation();
    const [action, setAction] = useState<"edit" | "delete" | null>(null);
    const name = cardholderName(cardholder.user);
    const { firstName, lastName, email } = cardholder.user;
    const initials =
        [firstName, lastName].map((part) => part?.trim()[0]).join("") || email[0] || "?";
    const active = cardholder.status === "active";
    const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(
        new Date(cardholder.createdAt),
    );

    return (
        <>
            <RecordHeader
                title={name}
                avatar={
                    <span
                        aria-hidden="true"
                        className="grid size-12 shrink-0 self-start place-items-center rounded-full bg-brand-leaf/10 font-display text-lg font-bold text-brand-leaf sm:size-14 sm:text-xl"
                    >
                        {initials.toLocaleUpperCase(locale)}
                    </span>
                }
                badge={
                    <PaymentBadge
                        icon={active ? CircleCheck : CirclePause}
                        tone={active ? "success" : "pending"}
                    >
                        {cardholderStatusLabel(t, cardholder.status)}
                    </PaymentBadge>
                }
                subtitle={
                    <>
                        {t("team.createdAt")} <time dateTime={cardholder.createdAt}>{date}</time>
                    </>
                }
                actions={[
                    {
                        label: t("cardholders.action.edit"),
                        variant: "primary",
                        icon: <Pencil aria-hidden="true" size={16} />,
                        onSelect: () => setAction("edit"),
                    },
                    {
                        label: t("cardholders.action.delete"),
                        icon: <UserRoundMinus aria-hidden="true" size={16} />,
                        destructive: true,
                        overflow: true,
                        onSelect: () => setAction("delete"),
                    },
                ]}
            />
            <RecordTabs
                label={t("cardholders.title")}
                tabs={tabs}
                active={resource ?? "details"}
                state={detailsState}
            />
            {resource === "cards" ? (
                <CardsTable
                    accountId={accountId}
                    walletId={walletId}
                    cardholderId={cardholder.id}
                    fromCardholder
                />
            ) : (
                <CardholderOverview
                    cardholder={cardholder}
                    accountId={accountId}
                    walletId={walletId}
                />
            )}
            {action && (
                <CardholderActionDialog
                    key={action}
                    accountId={accountId}
                    cardholder={cardholder}
                    action={action}
                    onClose={() => setAction(null)}
                    onSuccess={() => {
                        setAction(null);
                        if (action === "delete")
                            navigate(backTo, { replace: true, state: backState });
                    }}
                />
            )}
        </>
    );
}

export default function CardholderDetailsPage() {
    const memberReturn = useMemberReturn();
    const { accountId = "", cardholderId = "", resource } = useParams();
    const { t } = useI18n();
    const location = useLocation();
    const { can } = useAccountPermissions(accountId);
    const canViewCards = can("account.cards.manage");
    const detailsPath = cardholderDetailsPath(accountId, cardholderId);
    const detailsTo = { pathname: detailsPath, search: location.search };
    const tabs = [{ id: "details", label: t("cards.details"), to: detailsTo }];
    if (canViewCards) {
        tabs.push({
            id: "cards",
            label: t("accounts.navCards"),
            to: { ...detailsTo, pathname: `${detailsPath}/cards` },
        });
    }
    const walletId = new URLSearchParams(location.search).get("walletId") || undefined;
    const walletReturn = walletId ? location.state?.walletReturn : undefined;
    const backTo = walletReturn
        ? {
              pathname: `/app/accounts/${accountId}/wallets/${walletId}`,
              search: walletReturn.search,
          }
        : (memberReturn?.to ??
          cardholdersDirectory(
              accountId,
              location.state?.directorySearch ??
                  (walletId ? `?${new URLSearchParams({ walletId })}` : ""),
          ));
    const {
        currentData: cardholder,
        error,
        refetch,
    } = useAccountCardholderQuery({ accountId, cardholderId }, { refetchOnMountOrArgChange: true });
    const apiError = error && getApiError(error, t);

    if (resource !== undefined && (resource !== "cards" || !canViewCards)) {
        return <Navigate to={detailsTo} replace state={location.state} />;
    }

    return (
        <section className="@container mx-auto max-w-5xl space-y-5">
            <Link
                to={backTo}
                state={memberReturn?.state ?? walletReturn?.state}
                className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
            >
                <ArrowLeft size={16} aria-hidden="true" />
                {memberReturn?.label ??
                    t(walletReturn ? "wallets.backToWallet" : "cardholders.back")}
            </Link>
            {apiError ? (
                <div className="flex flex-wrap items-center gap-3">
                    <p role="alert" className="text-sm text-danger">
                        {apiError.message}
                    </p>
                    {apiError.status !== 404 && (
                        <Button variant="secondary" size="small" onClick={() => void refetch()}>
                            {t("accounts.retry")}
                        </Button>
                    )}
                </div>
            ) : cardholder ? (
                <CardholderRecord
                    key={`${accountId}/${cardholderId}`}
                    cardholder={cardholder}
                    accountId={accountId}
                    walletId={walletId}
                    resource={resource}
                    tabs={tabs}
                    backTo={backTo}
                    backState={memberReturn?.state ?? walletReturn?.state}
                />
            ) : (
                <p role="status" className="text-sm text-muted-foreground">
                    {t("route.loading")}
                </p>
            )}
        </section>
    );
}
