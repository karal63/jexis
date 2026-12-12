import { ArrowLeft, ArrowLeftRight, Eye, FlaskConical, Pencil, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams, type To } from "react-router-dom";
import { useAppSelector } from "@/app/hooks";
import { cardholderDetailsPath } from "@/features/cardholders/cardholderLabels";
import { CardActionDialog, type CardAction } from "@/features/cards/CardActionDialog";
import { CardRelationLink } from "@/features/cards/CardRelationLink";
import { CardSecretsDialog } from "@/features/cards/CardSecretsDialog";
import {
    cardsDirectory,
    cardStatusLabel,
    cardTypeLabel,
    formatCardAmount,
    myCardsDirectory,
} from "@/features/cards/cardLabels";
import {
    useAccountCardQuery,
    useCardAuthorizationsQuery,
    useCardDisputesQuery,
    useCardTransactionsQuery,
    type Card,
    type CardKey,
} from "@/features/cards/cardsApi";
import {
    AuthorizationRecords,
    DisputeRecords,
    TransactionRecords,
} from "@/features/records/FinancialRecords";
import { getApiError } from "@/shared/api/apiError";
import { useI18n } from "@/shared/i18n/useI18n";
import { Button } from "@/shared/ui/button";
import { RecordHeader } from "@/shared/ui/record-header";
import { RecordTabs } from "@/shared/ui/record-tabs";

const activityTabs = ["transactions", "authorizations", "disputes"] as const;

function CardRecord({
    card,
    cardKey,
    directory,
    resource,
    backTo,
    backState,
}: {
    card: Card;
    cardKey: CardKey;
    directory: string;
    resource?: (typeof activityTabs)[number];
    backTo: To;
    backState?: unknown;
}) {
    const { t, locale } = useI18n();
    const navigate = useNavigate();
    const { state: detailsState } = useLocation();
    const detailsPath = `${directory}/${cardKey.cardId}`;
    const userId = useAppSelector((state) => state.session.user?.id);
    const [action, setAction] = useState<CardAction | null>(null);
    const [revealing, setRevealing] = useState(false);
    const canReveal = userId === card.user.id;
    const pendingReplacement = !!card.pendingReplacementReason;
    const person =
        [card.user.firstName, card.user.lastName].filter(Boolean).join(" ") || card.user.email;
    const fields: Record<string, ReactNode> = {
        [t("team.status")]: cardStatusLabel(t, card.status),
        [t("team.cardholder")]: (
            <CardRelationLink accountId={cardKey.accountId} card={card} relation="cardholder" />
        ),
        [t("cards.assignedTo")]: person,
        [t("team.wallet")]: (
            <CardRelationLink accountId={cardKey.accountId} card={card} relation="wallet" />
        ),
        [t("team.brand")]: card.brand,
        [t("team.type")]: cardTypeLabel(t, card.type),
        [t("team.currency")]: card.currency.toUpperCase(),
        [t("cards.expiryYear")]: card.expYear,
        [t("team.createdAt")]: new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(
            new Date(card.createdAt),
        ),
    };

    return (
        <>
            <RecordHeader
                title={t("cards.endingIn", { last4: card.last4 })}
                actions={[
                    canReveal && {
                        label: t("cards.reveal"),
                        icon: <Eye aria-hidden="true" size={16} />,
                        onSelect: () => setRevealing(true),
                    },
                    card.status !== "canceled" && {
                        label: t("cards.edit"),
                        icon: <Pencil aria-hidden="true" size={16} />,
                        onSelect: () => setAction("edit"),
                    },
                    (card.status !== "canceled" || pendingReplacement) && {
                        label: t(pendingReplacement ? "cards.resumeReplacement" : "cards.replace"),
                        icon: <ArrowLeftRight aria-hidden="true" size={16} />,
                        onSelect: () => setAction("replace"),
                    },
                    import.meta.env.DEV &&
                        card.status === "active" && {
                            label: t("cards.testPayment"),
                            icon: <FlaskConical aria-hidden="true" size={16} />,
                            onSelect: () => setAction("testPayment"),
                        },
                    !pendingReplacement && {
                        label: t("cards.delete"),
                        icon: <Trash2 aria-hidden="true" size={16} />,
                        destructive: true,
                        onSelect: () => setAction("delete"),
                    },
                ]}
            />
            <RecordTabs
                label={t("accounts.navCards")}
                tabs={[
                    { id: "details", label: t("cards.details"), to: detailsPath },
                    ...activityTabs.map((tab) => ({
                        id: tab,
                        label: t(`team.records.${tab}`),
                        to: `${detailsPath}/${tab}`,
                    })),
                ]}
                active={resource ?? "details"}
                state={detailsState}
            />
            {resource === "transactions" ? (
                <TransactionRecords scope={cardKey} useQuery={useCardTransactionsQuery} />
            ) : resource === "authorizations" ? (
                <AuthorizationRecords
                    scope={cardKey}
                    useQuery={useCardAuthorizationsQuery}
                    empty={t("cards.noAuthorizations")}
                />
            ) : resource === "disputes" ? (
                <DisputeRecords scope={cardKey} useQuery={useCardDisputesQuery} />
            ) : (
                <>
                    <dl className="grid gap-4 rounded-lg border bg-card p-5 sm:grid-cols-2 lg:grid-cols-3">
                        {Object.entries(fields).map(([label, value]) => (
                            <div className="min-w-0" key={label}>
                                <dt className="text-sm text-muted-foreground">{label}</dt>
                                <dd className="mt-1 text-sm font-medium wrap-anywhere">
                                    {value ?? "—"}
                                </dd>
                            </div>
                        ))}
                    </dl>
                    <section className="space-y-3 rounded-lg border bg-card p-5">
                        <h2 className="font-display text-lg font-semibold">{t("cards.limits")}</h2>
                        {card.spendingLimits?.length ? (
                            <dl className="space-y-2">
                                {card.spendingLimits.map(({ interval, amount }, index) => (
                                    <div
                                        key={`${interval}-${index}`}
                                        className="flex flex-wrap justify-between gap-2 text-sm"
                                    >
                                        <dt>{t(`cards.interval.${interval}`)}</dt>
                                        <dd className="font-medium tabular-nums">
                                            {formatCardAmount(amount, card.currency, locale)}
                                        </dd>
                                    </div>
                                ))}
                            </dl>
                        ) : (
                            <p className="text-sm text-muted-foreground">{t("cards.noLimits")}</p>
                        )}
                    </section>
                    {pendingReplacement && (
                        <p role="status" className="text-sm text-muted-foreground">
                            {t("cards.replacementPending")}
                        </p>
                    )}
                    {card.replacementCardId && (
                        <Link
                            to={`${directory}/${card.replacementCardId}`}
                            state={detailsState}
                            className="inline-flex text-sm font-medium text-brand-leaf underline-offset-4 hover:underline"
                        >
                            {t("cards.viewReplacement")}
                        </Link>
                    )}
                </>
            )}
            {action && (
                <CardActionDialog
                    key={action}
                    action={action}
                    card={card}
                    cardKey={cardKey}
                    onClose={() => setAction(null)}
                    onComplete={(replacement) => {
                        setAction(null);
                        if (replacement) {
                            navigate(`${directory}/${replacement.id}`, {
                                replace: true,
                                state: detailsState,
                            });
                        } else if (action === "delete") {
                            navigate(backTo, { replace: true, state: backState });
                        }
                    }}
                />
            )}
            {revealing && canReveal && (
                <CardSecretsDialog card={card} onClose={() => setRevealing(false)} />
            )}
        </>
    );
}

export default function CardDetailsPage() {
    const { accountId = "", cardId = "", resource } = useParams();
    const activity = activityTabs.find((tab) => tab === resource);
    const { t } = useI18n();
    const location = useLocation();
    const directory = cardsDirectory(accountId);
    const fromMyCards = location.state?.fromMyCards === true;
    const returnDirectory = fromMyCards ? myCardsDirectory(accountId) : directory;
    const directorySearch =
        typeof location.state?.directorySearch === "string" &&
        location.state.directorySearch.startsWith("?")
            ? location.state.directorySearch
            : "";
    const cardKey = { accountId, cardId };
    const detailsPath = `${directory}/${cardId}`;
    const {
        currentData: card,
        error,
        refetch,
    } = useAccountCardQuery(cardKey, { refetchOnMountOrArgChange: true });
    const cardholderReturn =
        card && !card.cardholderDeleted ? location.state?.cardholderReturn : undefined;
    const walletReturn =
        typeof location.state?.walletReturn?.walletId === "string"
            ? location.state.walletReturn
            : undefined;
    const backTo = walletReturn
        ? {
              pathname: `/app/accounts/${accountId}/wallets/${encodeURIComponent(walletReturn.walletId)}`,
              search: walletReturn.search,
          }
        : cardholderReturn && card
          ? {
                pathname: `${cardholderDetailsPath(accountId, card.cardHolder.id)}/cards`,
                search: cardholderReturn.search,
            }
          : returnDirectory + directorySearch;
    const backState = walletReturn?.state ?? cardholderReturn?.state;
    const backLabel = walletReturn
        ? "wallets.backToWallet"
        : cardholderReturn
          ? "cards.backToCardholder"
          : fromMyCards
            ? "cards.backToMyCards"
            : "cards.back";

    if (resource !== undefined && !activity) {
        return <Navigate to={detailsPath} replace state={location.state} />;
    }

    return (
        <section className="space-y-5">
            <Link
                to={backTo}
                state={backState}
                className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
            >
                <ArrowLeft size={16} aria-hidden="true" />
                {t(backLabel)}
            </Link>
            {error ? (
                <div className="flex flex-wrap items-center gap-3">
                    <p role="alert" className="text-sm text-danger">
                        {getApiError(error, t).status === 404
                            ? t("cards.notFound")
                            : getApiError(error, t).message}
                    </p>
                    <Button variant="secondary" size="small" onClick={() => refetch()}>
                        {t("accounts.retry")}
                    </Button>
                </div>
            ) : card ? (
                <CardRecord
                    key={`${accountId}/${cardId}`}
                    card={card}
                    cardKey={cardKey}
                    directory={directory}
                    resource={activity}
                    backTo={backTo}
                    backState={backState}
                />
            ) : (
                <p role="status" className="text-sm text-muted-foreground">
                    {t("route.loading")}
                </p>
            )}
        </section>
    );
}
