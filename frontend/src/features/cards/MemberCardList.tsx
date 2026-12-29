import { ChevronRight, ChevronUp, Eye } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { useI18n } from "@/shared/i18n/useI18n";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { CardSecretsDialog } from "./CardSecretsDialog";
import { MemberCardLimits } from "./MemberCardLimits";
import { cardStatusLabel, cardTypeLabel } from "./cardLabels";
import type { Card } from "./cardsApi";

const landscapes = [
    ["#103129", "#255541", "#638e64", "#b5d28d", "#f1f5b2"],
    ["#20264c", "#38477d", "#677bb5", "#aebfe2", "#ffe2c4"],
    ["#48271d", "#904e35", "#bd7c51", "#eab180", "#ffe3aa"],
    ["#272036", "#503458", "#98769e", "#d0acd0", "#ffdfa5"],
];

function Landscape({ index }: { index: number }) {
    const id = useId();
    const [base, shade, ridge, sky, sun] = landscapes[index % landscapes.length];
    return (
        <svg
            aria-hidden="true"
            className="absolute inset-0 -z-10 size-full"
            viewBox="0 0 360 160"
            preserveAspectRatio="xMidYMid slice"
        >
            <defs>
                <linearGradient id={id} x1="0" y1=".65" x2="1" y2=".23">
                    <stop stopColor={base} />
                    <stop offset=".38" stopColor={shade} />
                    <stop offset="1" stopColor={sky} />
                </linearGradient>
                <linearGradient id={id + "-fade"}>
                    <stop stopColor={base} stopOpacity=".85" />
                    <stop offset=".68" stopColor={base} stopOpacity="0" />
                </linearGradient>
            </defs>
            <rect width="360" height="160" fill={`url(#${id})`} />
            <circle cx="233" cy="68" r="24" fill={sun} />
            <path
                d="M0 42 C114 44 131 114 230 75 S329 46 400 58 V160H0Z"
                fill={ridge}
                opacity=".76"
            />
            <path
                d="M0 24 C75 25 147 91 216 90 C308 88 318 39 400 54 V160H0Z"
                fill={shade}
                opacity=".53"
            />
            <path
                d="M0 60 C68 34 150 103 240 103 S323 80 400 74 V160H0Z"
                fill={shade}
                opacity=".9"
            />
            <path d="M0 90 Q85 55 193 110 T400 92 V160H0Z" fill={base} opacity=".72" />
            <path d="M0 114 C163 79 238 174 400 105 V160H0Z" fill={base} />
            <rect width="360" height="160" fill={`url(#${id}-fade)`} />
        </svg>
    );
}

function MemberCardRow({
    card,
    index,
    accountId,
    open,
    onToggle,
    owned,
}: {
    card: Card;
    index: number;
    accountId: string;
    open: boolean;
    onToggle: () => void;
    owned: boolean;
}) {
    const { t } = useI18n();
    const [revealing, setRevealing] = useState(false);
    const toggle = useRef<HTMLButtonElement>(null);
    // Closing a taller row above this one can move the selected card out of view.
    useLayoutEffect(() => {
        if (open) toggle.current?.scrollIntoView?.({ block: "nearest" });
    }, [open]);
    const id = useId();
    const wallet = card.treasuryAccount.name;
    const type = cardTypeLabel(t, card.type);
    return (
        <li className="py-2">
            <button
                ref={toggle}
                type="button"
                aria-expanded={open}
                aria-controls={id}
                aria-label={`${wallet} · ${type} · ${t("cards.endingIn", { last4: card.last4 })}${open ? ` · ${cardStatusLabel(t, card.status)} · ${card.brand} · ${card.currency.toUpperCase()}` : ""}`}
                onClick={onToggle}
                className={cn(
                    "flex w-full scroll-m-4 cursor-pointer rounded-xl text-left wrap-anywhere transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                    open
                        ? "relative isolate min-h-36 flex-col justify-between gap-6 overflow-hidden bg-brand-forest p-5 text-white shadow-sm"
                        : "items-center gap-3 px-1.5 py-3 hover:bg-accent/70",
                )}
            >
                {open ? (
                    <>
                        <Landscape index={index} />
                        <span className="flex w-full flex-wrap items-start justify-between gap-2">
                            <span className="font-display text-xl font-bold tracking-tight">
                                {wallet}
                            </span>
                            <span className="flex items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 text-xs font-medium">
                                <span
                                    className={cn(
                                        "size-1.5 rounded-full",
                                        card.status === "active" ? "bg-[#c7ed9e]" : "bg-white/70",
                                    )}
                                />
                                {cardStatusLabel(t, card.status)}
                                <ChevronUp size={14} aria-hidden="true" />
                            </span>
                        </span>
                        <span className="flex w-full flex-wrap items-end justify-between gap-2">
                            <span>
                                <span className="block font-display text-lg font-bold tracking-widest">
                                    •••• {card.last4}
                                </span>
                                <span className="text-xs text-white/90">
                                    {type} · {card.currency.toUpperCase()}
                                </span>
                            </span>
                            <span className="text-xl font-black tracking-tighter uppercase italic">
                                {card.brand}
                            </span>
                        </span>
                    </>
                ) : (
                    <>
                        <span className="relative isolate h-9 w-14 shrink-0 overflow-hidden rounded-md">
                            <Landscape index={index} />
                            <span className="absolute top-2.5 left-2 h-1.5 w-2 rounded-[2px] bg-[#f4dfb6]" />
                        </span>
                        <span className="min-w-0">
                            <span className="block text-sm font-semibold">{wallet}</span>
                            <span className="block pt-0.5 text-xs text-muted-foreground">
                                {type} · •••• {card.last4}
                            </span>
                        </span>
                        <ChevronRight
                            className="ml-auto shrink-0 text-muted-foreground"
                            aria-hidden="true"
                            size={18}
                        />
                    </>
                )}
            </button>
            <div id={id} hidden={!open}>
                {open && owned && (
                    <>
                        <MemberCardLimits card={card} accountId={accountId} />
                        <Button
                            className="mt-4 w-full rounded-xl"
                            aria-label={t("cards.revealEndingIn", { last4: card.last4 })}
                            onClick={() => setRevealing(true)}
                        >
                            <Eye size={16} aria-hidden="true" />
                            {t("cards.reveal")}
                        </Button>
                        {revealing && (
                            <CardSecretsDialog card={card} onClose={() => setRevealing(false)} />
                        )}
                    </>
                )}
            </div>
        </li>
    );
}

export function MemberCardList({
    cards,
    accountId,
    userId,
}: {
    cards: Card[];
    accountId: string;
    userId?: string;
}) {
    const [selected, setSelected] = useState<string | null>(null);
    return (
        <ul className="divide-y">
            {cards.map((card, index) => (
                <MemberCardRow
                    key={card.id}
                    accountId={accountId}
                    card={card}
                    index={index}
                    owned={!!userId && userId === card.user.id}
                    open={selected === card.id}
                    onToggle={() => setSelected(selected === card.id ? null : card.id)}
                />
            ))}
        </ul>
    );
}
