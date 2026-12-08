import { ArrowLeft, Eye } from "lucide-react";
import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import { useAppSelector } from "@/app/hooks";
import { CardActionDialog, type CardAction } from "@/features/cards/CardActionDialog";
import { CardSecretsDialog } from "@/features/cards/CardSecretsDialog";
import { cardStatusLabel, cardTypeLabel, formatCardAmount } from "@/features/cards/cardLabels";
import {
    useAccountCardQuery,
    useCardDisputesQuery,
    useCardTransactionsQuery,
    type Card,
    type CardKey,
} from "@/features/cards/cardsApi";
import { DisputeRecords, TransactionRecords } from "@/features/records/FinancialRecords";
import { getApiError } from "@/shared/api/apiError";
import { useI18n } from "@/shared/i18n/useI18n";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";

const activityTabs = ["transactions", "disputes"] as const;

function CardDetails({
    card,
    cardKey,
    directory,
    directorySearch,
}: {
    card: Card;
    cardKey: CardKey;
    directory: string;
    directorySearch: string;
}) {
    const { t, locale } = useI18n();
    const navigate = useNavigate();
    const userId = useAppSelector((state) => state.session.user?.id);
    const [action, setAction] = useState<CardAction | null>(null);
    const [revealing, setRevealing] = useState(false);
    const canReveal = userId === card.user.id;
    const pendingReplacement = !!card.pendingReplacementReason;
    const person =
        [card.user.firstName, card.user.lastName].filter(Boolean).join(" ") || card.user.email;
    const fields = [
        [t("team.status"), cardStatusLabel(t, card.status)],
        [t("team.cardholder"), card.cardHolder.name],
        [t("cards.assignedTo"), person],
        [t("team.wallet"), card.treasuryAccount.name],
        [t("team.brand"), card.brand],
        [t("team.type"), cardTypeLabel(t, card.type)],
        [t("team.currency"), card.currency.toUpperCase()],
        [t("cards.expiryYear"), card.expYear],
        [
            t("team.createdAt"),
            new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(
                new Date(card.createdAt),
            ),
        ],
    ];

    return (
        <>
            <dl className="grid gap-4 rounded-lg border bg-card p-5 sm:grid-cols-2 lg:grid-cols-3">
                {fields.map(([label, value]) => (
                    <div className="min-w-0" key={label}>
                        <dt className="text-sm text-muted-foreground">{label}</dt>
                        <dd className="mt-1 text-sm font-medium wrap-anywhere">{value ?? "—"}</dd>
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
                    state={{ directorySearch }}
                    className="inline-flex text-sm font-medium text-brand-leaf underline-offset-4 hover:underline"
                >
                    {t("cards.viewReplacement")}
                </Link>
            )}
            <div className="flex flex-wrap gap-2">
                {canReveal && (
                    <Button onClick={() => setRevealing(true)}>
                        <Eye aria-hidden="true" size={16} />
                        {t("cards.reveal")}
                    </Button>
                )}
                {card.status !== "canceled" && (
                    <Button variant="secondary" onClick={() => setAction("edit")}>
                        {t("cards.edit")}
                    </Button>
                )}
                {(card.status !== "canceled" || pendingReplacement) && (
                    <Button variant="secondary" onClick={() => setAction("replace")}>
                        {t(pendingReplacement ? "cards.resumeReplacement" : "cards.replace")}
                    </Button>
                )}
                {!pendingReplacement && (
                    <Button
                        variant="secondary"
                        className="border-danger-line text-danger"
                        onClick={() => setAction("delete")}
                    >
                        {t("cards.delete")}
                    </Button>
                )}
                {import.meta.env.DEV && card.status === "active" && (
                    <Button variant="secondary" onClick={() => setAction("testPayment")}>
                        {t("cards.testPayment")}
                    </Button>
                )}
            </div>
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
                                state: { directorySearch },
                            });
                        } else if (action === "delete") {
                            navigate(directory + directorySearch, { replace: true });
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
    const { t } = useI18n();
    const location = useLocation();
    const directory = `/app/accounts/${accountId}/cards`;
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

    if (resource && resource !== "transactions" && resource !== "disputes") {
        return <Navigate to={detailsPath} replace state={{ directorySearch }} />;
    }

    return (
        <section className="space-y-5">
            <Link
                to={directory + directorySearch}
                className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
            >
                <ArrowLeft size={16} aria-hidden="true" />
                {t("cards.back")}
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
                <>
                    <h1 className="font-display text-2xl font-bold tracking-tight">
                        {t("cards.endingIn", { last4: card.last4 })}
                    </h1>
                    <nav
                        aria-label={t("accounts.navCards")}
                        className="flex gap-4 overflow-x-auto border-b border-border"
                    >
                        {(["details", ...activityTabs] as const).map((tab) => (
                            <Link
                                key={tab}
                                to={tab === "details" ? detailsPath : `${detailsPath}/${tab}`}
                                aria-current={tab === (resource ?? "details") ? "page" : undefined}
                                state={{ directorySearch }}
                                className={cn(
                                    "whitespace-nowrap border-b-2 px-1 py-2.5 text-sm font-semibold focus-visible:outline-ring",
                                    tab === (resource ?? "details")
                                        ? "border-brand-leaf text-brand-leaf"
                                        : "border-transparent text-muted-foreground hover:text-foreground",
                                )}
                            >
                                {t(tab === "details" ? "cards.details" : `team.records.${tab}`)}
                            </Link>
                        ))}
                    </nav>
                    {resource === "transactions" ? (
                        <TransactionRecords scope={cardKey} useQuery={useCardTransactionsQuery} />
                    ) : resource === "disputes" ? (
                        <DisputeRecords scope={cardKey} useQuery={useCardDisputesQuery} />
                    ) : (
                        <CardDetails
                            key={`${accountId}/${cardId}`}
                            card={card}
                            cardKey={cardKey}
                            directory={directory}
                            directorySearch={directorySearch}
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
