import {
    ArrowLeft,
    ArrowLeftRight,
    CircleCheck,
    CircleMinus,
    CirclePause,
    Eye,
    FlaskConical,
    Pencil,
    Trash2,
} from "lucide-react";
import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams, type To } from "react-router-dom";
import { useAppSelector } from "@/app/hooks";
import { useAccountPermissions } from "@/features/accounts";
import { cardholderDetailsPath } from "@/features/cardholders/cardholderLabels";
import { CardActionDialog, type CardAction } from "@/features/cards/CardActionDialog";
import { CardOverview } from "@/features/cards/CardOverview";
import { CardSecretsDialog } from "@/features/cards/CardSecretsDialog";
import { CardSpendingLimits } from "@/features/cards/CardSpendingLimits";
import { cardsDirectory, cardStatusLabel, myCardsDirectory } from "@/features/cards/cardLabels";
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
import { PaymentBadge } from "@/features/records/PaymentReceipt";
import { transactionsDirectory } from "@/features/transactions/transactionLabels";
import { useMemberReturn } from "@/features/members/useMemberReturn";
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
    const { search, state: detailsState } = useLocation();
    const { can } = useAccountPermissions(cardKey.accountId);
    const activityState = { cardReturn: { cardId: cardKey.cardId, search, state: detailsState } };
    const detailsPath = `${directory}/${cardKey.cardId}`;
    const userId = useAppSelector((state) => state.session.user?.id);
    const [action, setAction] = useState<CardAction | null>(null);
    const [revealing, setRevealing] = useState(false);
    const canReveal = userId === card.user.id;
    const pendingReplacement = !!card.pendingReplacementReason;
    const status = {
        active: { icon: CircleCheck, tone: "success" },
        inactive: { icon: CirclePause, tone: "pending" },
        canceled: { icon: CircleMinus, tone: "neutral" },
    } as const;

    return (
        <>
            <RecordHeader
                title={t("cards.endingIn", { last4: card.last4 })}
                badge={
                    <PaymentBadge {...status[card.status]}>
                        {cardStatusLabel(t, card.status)}
                    </PaymentBadge>
                }
                subtitle={
                    <>
                        {t("team.createdAt")}{" "}
                        <time dateTime={card.createdAt}>
                            {new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(
                                new Date(card.createdAt),
                            )}
                        </time>
                    </>
                }
                actions={[
                    canReveal && {
                        label: t("cards.reveal"),
                        icon: <Eye aria-hidden="true" size={16} />,
                        onSelect: () => setRevealing(true),
                    },
                    card.status !== "canceled" && {
                        label: t("cards.edit"),
                        variant: "primary",
                        icon: <Pencil aria-hidden="true" size={16} />,
                        onSelect: () => setAction("edit"),
                    },
                    (card.status !== "canceled" || pendingReplacement) && {
                        label: t(pendingReplacement ? "cards.resumeReplacement" : "cards.replace"),
                        overflow: !pendingReplacement,
                        icon: <ArrowLeftRight aria-hidden="true" size={16} />,
                        onSelect: () => setAction("replace"),
                    },
                    import.meta.env.DEV &&
                        card.status === "active" && {
                            label: t("cards.testPayment"),
                            overflow: true,
                            icon: <FlaskConical aria-hidden="true" size={16} />,
                            onSelect: () => setAction("testPayment"),
                        },
                    !pendingReplacement && {
                        label: t("cards.delete"),
                        icon: <Trash2 aria-hidden="true" size={16} />,
                        destructive: true,
                        overflow: true,
                        onSelect: () => setAction("delete"),
                    },
                ]}
            />
            <RecordTabs
                compactOnMobile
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
                <TransactionRecords
                    scope={cardKey}
                    useQuery={useCardTransactionsQuery}
                    details={
                        can("account.wallets.view")
                            ? {
                                  directory: transactionsDirectory(cardKey.accountId),
                                  state: activityState,
                              }
                            : undefined
                    }
                />
            ) : resource === "authorizations" ? (
                <AuthorizationRecords
                    scope={cardKey}
                    useQuery={useCardAuthorizationsQuery}
                    details={{ directory: `${detailsPath}/authorizations`, state: activityState }}
                    empty={t("cards.noAuthorizations")}
                />
            ) : resource === "disputes" ? (
                <DisputeRecords scope={cardKey} useQuery={useCardDisputesQuery} />
            ) : (
                <>
                    {pendingReplacement && (
                        <p
                            role="status"
                            className="rounded-lg bg-accent px-4 py-3 text-sm font-medium"
                        >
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
                    <div className="grid items-start gap-8 pt-2 @2xl:grid-cols-[minmax(0,0.82fr)_minmax(0,1fr)] @4xl:gap-16">
                        <CardOverview card={card} accountId={cardKey.accountId} />
                        <CardSpendingLimits
                            card={card}
                            cardKey={cardKey}
                            onEdit={
                                card.status !== "canceled"
                                    ? () => setAction("editLimits")
                                    : undefined
                            }
                        />
                    </div>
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
    const memberReturn = useMemberReturn();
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
          : (memberReturn?.to ?? returnDirectory + directorySearch);
    const backState = memberReturn?.state ?? walletReturn?.state ?? cardholderReturn?.state;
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
        <section className="@container mx-auto max-w-5xl space-y-5">
            <Link
                to={backTo}
                state={backState}
                className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
            >
                <ArrowLeft size={16} aria-hidden="true" />
                {memberReturn?.label ?? t(backLabel)}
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
