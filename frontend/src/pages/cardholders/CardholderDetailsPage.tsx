import { ArrowLeft, Pencil, UserRoundMinus } from "lucide-react";
import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams, type To } from "react-router-dom";
import { useAccountPermissions } from "@/features/accounts";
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
    canViewMember,
    walletId,
    resource,
    tabs,
    backTo,
    backState,
}: {
    cardholder: Cardholder;
    accountId: string;
    canViewMember: boolean;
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
    const { member } = cardholder;
    const memberName = member?.effectiveDisplayName || name;
    const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(
        new Date(cardholder.createdAt),
    );
    const countryCode = cardholder.billingCountry;
    const country = /^[A-Za-z]{2}$/.test(countryCode)
        ? (new Intl.DisplayNames(locale, { type: "region" }).of(countryCode) ?? countryCode)
        : countryCode;
    const address = [
        cardholder.billingAddressLine1,
        cardholder.billingAddressLine2,
        [cardholder.billingCity, cardholder.billingState, cardholder.billingPostalCode]
            .filter(Boolean)
            .join(" "),
        country,
    ].filter(Boolean);

    return (
        <>
            <RecordHeader
                title={name}
                subtitle={
                    member && (
                        <>
                            {t("cardholders.member")} ·{" "}
                            {canViewMember ? (
                                <Link
                                    to={`/app/accounts/${accountId}/members/${member.id}`}
                                    className="font-medium text-brand-leaf underline-offset-4 hover:underline focus-visible:outline-ring"
                                >
                                    {memberName}
                                </Link>
                            ) : (
                                memberName
                            )}
                        </>
                    )
                }
                actions={[
                    {
                        label: t("cardholders.action.edit"),
                        icon: <Pencil aria-hidden="true" size={16} />,
                        onSelect: () => setAction("edit"),
                    },
                    {
                        label: t("cardholders.action.delete"),
                        icon: <UserRoundMinus aria-hidden="true" size={16} />,
                        destructive: true,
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
                <dl className="grid gap-5 rounded-lg border bg-card p-5 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                        <dt className="text-sm text-muted-foreground">{t("common.email")}</dt>
                        <dd className="mt-1 wrap-anywhere text-sm font-medium">
                            {cardholder.user.email}
                        </dd>
                    </div>
                    <div>
                        <dt className="text-sm text-muted-foreground">{t("team.status")}</dt>
                        <dd className="mt-1 text-sm font-medium">
                            {cardholderStatusLabel(t, cardholder.status)}
                        </dd>
                    </div>
                    <div>
                        <dt className="text-sm text-muted-foreground">
                            {t("cardholders.billingAddress")}
                        </dt>
                        <dd className="mt-1 wrap-anywhere text-sm font-medium">
                            {address.map((line, index) => (
                                <span key={index} className="block">
                                    {line}
                                </span>
                            ))}
                        </dd>
                    </div>
                    <div>
                        <dt className="text-sm text-muted-foreground">{t("team.createdAt")}</dt>
                        <dd className="mt-1 text-sm font-medium">{date}</dd>
                    </div>
                </dl>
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
        <section className="space-y-5">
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
                    canViewMember={can("account.members.manage")}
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
