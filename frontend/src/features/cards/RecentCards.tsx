import { ArrowRight, ChevronRight, CreditCard } from "lucide-react";
import { Link, useLocation, type To } from "react-router-dom";
import { getApiError } from "@/shared/api/apiError";
import { useI18n } from "@/shared/i18n/useI18n";
import type { ListPage } from "@/shared/lib/useServerList";
import { Button } from "@/shared/ui/button";
import { CardStatusBadge } from "./CardStatusBadge";
import { CardThumbnail } from "./CardThumbnail";
import { cardsDirectory, cardTypeLabel } from "./cardLabels";
import type { Card } from "./cardsApi";

export function RecentCards({
    accountId,
    title,
    empty,
    allCards,
    cardState,
    canOpen,
    result: { currentData, error, refetch },
}: {
    accountId: string;
    title: string;
    empty: string;
    allCards: To;
    cardState: unknown;
    canOpen: boolean;
    result: { currentData?: ListPage<Card>; error?: unknown; refetch: () => unknown };
}) {
    const { t } = useI18n();
    const { state } = useLocation();

    return (
        <section className="@container min-w-0 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-xl font-bold tracking-tight @max-xs:text-lg">
                    {title}
                </h2>
                <Link
                    to={allCards}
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
                    {currentData.items.map((card) => {
                        const content = (
                            <>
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
                                        {cardTypeLabel(t, card.type)}
                                        {card.treasuryAccount?.name &&
                                            ` · ${card.treasuryAccount.name}`}
                                    </span>
                                </span>
                                <CardStatusBadge status={card.status} />
                                {canOpen && (
                                    <ChevronRight
                                        size={18}
                                        aria-hidden="true"
                                        className="shrink-0 text-muted-foreground @max-xs:hidden"
                                    />
                                )}
                            </>
                        );
                        const rowClass =
                            "flex items-center gap-3 py-5 focus-visible:outline-ring @max-xs:gap-2";
                        return (
                            <li key={card.id}>
                                {canOpen ? (
                                    <Link
                                        to={`${cardsDirectory(accountId)}/${card.id}`}
                                        state={cardState}
                                        className={`group ${rowClass}`}
                                    >
                                        {content}
                                    </Link>
                                ) : (
                                    <div className={rowClass}>{content}</div>
                                )}
                            </li>
                        );
                    })}
                </ul>
            ) : (
                <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed px-5 py-10 text-center">
                    <CreditCard
                        size={32}
                        strokeWidth={1.5}
                        className="text-brand-leaf"
                        aria-hidden="true"
                    />
                    <p className="text-sm text-muted-foreground">{empty}</p>
                </div>
            )}
        </section>
    );
}
