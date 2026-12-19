import { ChevronLeft, ChevronRight, Eye, Wallet } from "lucide-react";
import { useRef, useState } from "react";
import { useI18n } from "@/shared/i18n/useI18n";
import { Button } from "@/shared/ui/button";
import { CardFace } from "./CardOverview";
import { CardSecretsDialog } from "./CardSecretsDialog";
import { CardStatusBadge } from "./CardStatusBadge";
import { formatCardAmount } from "./cardLabels";
import type { Card } from "./cardsApi";

function CardSummary({ card, canReveal }: { card: Card; canReveal: boolean }) {
    const { t, locale } = useI18n();
    const [revealing, setRevealing] = useState(false);

    return (
        <div className="min-w-0 space-y-5 wrap-anywhere">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-xl font-bold tracking-tight">
                    {t("cards.endingIn", { last4: card.last4 })}
                </h3>
                <CardStatusBadge status={card.status} />
            </div>
            <dl className="divide-y border-y text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <dt className="flex items-center gap-2 text-muted-foreground">
                        <Wallet size={16} aria-hidden="true" />
                        {t("team.wallet")}
                    </dt>
                    <dd className="font-semibold">{card.treasuryAccount.name}</dd>
                </div>
                <div className="space-y-2 py-3">
                    <dt className="font-semibold">{t("cards.limits")}</dt>
                    {card.spendingLimits?.length ? (
                        card.spendingLimits.map(({ interval, amount }) => (
                            <dd key={interval} className="flex flex-wrap justify-between gap-2">
                                <span className="text-muted-foreground">
                                    {t(`cards.interval.${interval}`)}
                                </span>
                                <span className="font-medium tabular-nums">
                                    {formatCardAmount(amount, card.currency, locale)}
                                </span>
                            </dd>
                        ))
                    ) : (
                        <dd className="text-muted-foreground">{t("cards.noLimits")}</dd>
                    )}
                </div>
            </dl>
            {canReveal && (
                <Button
                    className="w-full @sm:w-auto"
                    aria-label={t("cards.revealEndingIn", { last4: card.last4 })}
                    onClick={() => setRevealing(true)}
                >
                    <Eye size={16} aria-hidden="true" />
                    {t("cards.reveal")}
                </Button>
            )}
            {canReveal && revealing && (
                <CardSecretsDialog card={card} onClose={() => setRevealing(false)} />
            )}
        </div>
    );
}

export function MemberCardCarousel({
    card,
    canReveal,
    index,
    total,
    onSelect,
}: {
    card: Card | undefined;
    canReveal: boolean;
    index: number;
    total: number;
    onSelect: (index: number) => void;
}) {
    const { t } = useI18n();
    const start = useRef<number | null>(null);
    const previous = () => onSelect((index + total - 1) % total);
    const next = () => onSelect((index + 1) % total);

    return (
        <div className="grid items-center gap-6 @2xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1fr)] @2xl:gap-10 @4xl:gap-16">
            <div className="mx-auto w-full max-w-sm min-w-0">
                <div
                    className="touch-pan-y touch-pinch-zoom select-none"
                    onPointerDown={(event) => {
                        if (!event.isPrimary || event.button !== 0 || total < 2) return;
                        event.currentTarget.setPointerCapture(event.pointerId);
                        start.current = event.clientX;
                    }}
                    onPointerCancel={() => {
                        start.current = null;
                    }}
                    onPointerUp={(event) => {
                        if (!event.isPrimary || start.current === null) return;
                        const distance = event.clientX - start.current;
                        start.current = null;
                        if (distance > 40) previous();
                        if (distance < -40) next();
                    }}
                >
                    {card ? (
                        <div
                            key={card.id}
                            className="motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200"
                        >
                            <CardFace card={card} />
                        </div>
                    ) : (
                        <div className="aspect-[1.586] rounded-2xl bg-muted motion-safe:animate-pulse" />
                    )}
                </div>
                {total > 1 && (
                    <div
                        className="mt-4 flex items-center justify-center gap-4"
                        onKeyDown={(event) => {
                            if (event.key === "ArrowLeft") previous();
                            else if (event.key === "ArrowRight") next();
                            else return;
                            event.preventDefault();
                        }}
                    >
                        <Button
                            variant="secondary"
                            className="size-11 rounded-full p-0"
                            aria-label={t("overview.previousCard")}
                            onClick={previous}
                        >
                            <ChevronLeft size={18} aria-hidden="true" />
                        </Button>
                        <span
                            aria-live="polite"
                            aria-atomic="true"
                            className="text-sm font-medium text-muted-foreground tabular-nums"
                        >
                            {t("overview.cardPosition", { position: index + 1, total })}
                            <span className="sr-only">
                                {" "}
                                {card && t("cards.endingIn", { last4: card.last4 })}
                            </span>
                        </span>
                        <Button
                            variant="secondary"
                            className="size-11 rounded-full p-0"
                            aria-label={t("overview.nextCard")}
                            onClick={next}
                        >
                            <ChevronRight size={18} aria-hidden="true" />
                        </Button>
                    </div>
                )}
            </div>
            {card ? (
                <CardSummary key={card.id} card={card} canReveal={canReveal} />
            ) : (
                <p role="status" className="text-sm text-muted-foreground">
                    {t("overview.loadingCards")}
                </p>
            )}
        </div>
    );
}
