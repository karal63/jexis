import { ArrowRight, ChevronRight, CreditCard } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { CardStatusBadge } from "@/features/cards/CardStatusBadge";
import { cardsDirectory, cardTypeLabel } from "@/features/cards/cardLabels";
import { useAccountCardsQuery } from "@/features/cards/cardsApi";
import { getApiError } from "@/shared/api/apiError";
import { useI18n } from "@/shared/i18n/useI18n";
import { CardThumbnail } from "@/features/cards/CardThumbnail";
import { Button } from "@/shared/ui/button";

export function RecentCards({
    accountId,
    cardholderId,
    walletId,
}: {
    accountId: string;
    cardholderId: string;
    walletId?: string;
}) {
    const { t } = useI18n();
    const { state, search } = useLocation();
    const { currentData, error, refetch } = useAccountCardsQuery(
        {
            accountId,
            params: {
                cardholderId,
                walletId,
                page: 1,
                pageSize: 3,
                sortBy: "createdAt",
                sortDirection: "desc",
            },
        },
        { refetchOnMountOrArgChange: true },
    );

    return (
        <section className="@container min-w-0 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-xl font-bold tracking-tight @max-xs:text-lg">
                    {t("cardholders.recentCards")}
                </h2>
                <Link
                    to={{
                        pathname: "cards",
                        search: walletId ? `?${new URLSearchParams({ walletId })}` : "",
                    }}
                    state={state}
                    className="inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-brand-leaf underline-offset-4 hover:underline focus-visible:outline-ring @max-xs:text-xs"
                >
                    {t("cards.showAll")}
                    <ArrowRight size={16} aria-hidden="true" />
                </Link>
            </div>
            {error ? (
                <div className="flex flex-wrap items-center gap-3">
                    <p role="alert" className="text-sm text-danger">
                        {getApiError(error, t).message}
                    </p>
                    <Button size="small" variant="secondary" onClick={() => refetch()}>
                        {t("accounts.retry")}
                    </Button>
                </div>
            ) : !currentData ? (
                <p role="status" className="text-sm text-muted-foreground">
                    {t("route.loading")}
                </p>
            ) : currentData.items.length ? (
                <ul className="divide-y border-t">
                    {currentData.items.map((card) => (
                        <li key={card.id}>
                            <Link
                                to={`${cardsDirectory(accountId)}/${card.id}`}
                                state={{ cardholderReturn: { fromOverview: true, search, state } }}
                                className="group flex items-center gap-3 py-5 focus-visible:outline-ring @max-xs:gap-2"
                            >
                                <CardThumbnail
                                    status={card.status}
                                    className="@max-xs:h-7 @max-xs:w-11"
                                />
                                <span className="min-w-0 flex-1 wrap-anywhere">
                                    <span className="block font-semibold group-hover:text-brand-leaf">
                                        <span className="capitalize">{card.brand}</span>{" "}
                                        <span className="whitespace-nowrap">
                                            <span aria-hidden="true">•••• {card.last4}</span>
                                            <span className="sr-only">
                                                {t("cards.endingIn", { last4: card.last4 })}
                                            </span>
                                        </span>
                                    </span>
                                    <span className="block text-sm text-muted-foreground">
                                        {cardTypeLabel(t, card.type)} · {card.treasuryAccount.name}
                                    </span>
                                </span>
                                <CardStatusBadge status={card.status} />
                                <ChevronRight
                                    size={18}
                                    aria-hidden="true"
                                    className="shrink-0 text-muted-foreground @max-xs:hidden"
                                />
                            </Link>
                        </li>
                    ))}
                </ul>
            ) : (
                <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed px-5 py-10 text-center">
                    <CreditCard
                        size={32}
                        strokeWidth={1.5}
                        className="text-brand-leaf"
                        aria-hidden="true"
                    />
                    <p className="text-sm text-muted-foreground">{t("cardholders.noCards")}</p>
                </div>
            )}
        </section>
    );
}
