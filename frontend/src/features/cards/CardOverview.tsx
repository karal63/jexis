import { Leaf, UserRound, Wallet } from "lucide-react";
import { useAccountPermissions } from "@/features/accounts";
import { cardholderName } from "@/features/cardholders/cardholderLabels";
import { useI18n } from "@/shared/i18n/useI18n";
import { cn } from "@/shared/lib/utils";
import { CardRelationLink } from "./CardRelationLink";
import { cardTypeLabel } from "./cardLabels";
import type { Card } from "./cardsApi";

export function CardFace({ card }: { card: Card }) {
    const { t } = useI18n();

    return (
        <div className="@container">
            <div
                className={cn(
                    "relative isolate flex aspect-[1.586] flex-col justify-between overflow-hidden rounded-[5cqw] bg-linear-to-br from-[#427655] via-[#1a4934] to-[#0b251d] p-[7cqw] text-white shadow-lg ring-1 ring-white/15 ring-inset",
                    card.status !== "active" && "grayscale-80",
                )}
            >
                <svg
                    aria-hidden="true"
                    viewBox="0 0 400 252"
                    className="absolute inset-0 -z-10 size-full text-[#c7ed9e] mask-[linear-gradient(to_right,#0002,#000_80%)]"
                    fill="none"
                >
                    <path
                        d="M92 252C344 214 210 26 400 -14V252Z"
                        fill="currentColor"
                        opacity=".06"
                    />
                    {Array.from({ length: 44 }, (_, i) => (
                        <path
                            key={i}
                            d="M-65 290L65 269C366 213 169 10 427 -18L480 -23"
                            stroke="currentColor"
                            strokeWidth=".8"
                            opacity=".32"
                            transform={`rotate(${i * 1.15} 300 138)`}
                        />
                    ))}
                </svg>
                <div className="flex items-center justify-between">
                    <span
                        aria-hidden="true"
                        className="flex items-center gap-[2cqw] font-display text-[6.5cqw] leading-none font-extrabold tracking-[-.08em]"
                    >
                        <span className="grid size-[8cqw] place-items-center rounded-[2.4cqw_2.4cqw_2.4cqw_0.8cqw] bg-[#c7ed9e] text-[#173c2a]">
                            <Leaf className="size-[4.6cqw]" />
                        </span>
                        jexis
                    </span>
                    <span className="text-[max(0.75rem,3.6cqw)] font-medium">
                        <span className="sr-only">{t("team.type")} </span>
                        {cardTypeLabel(t, card.type)}
                    </span>
                </div>
                <div>
                    <svg
                        aria-hidden="true"
                        viewBox="0 0 42 32"
                        className="mb-[3cqw] w-[11cqw] rounded-[1.6cqw] bg-linear-to-br from-[#cfac6b] via-[#f9eabc] to-[#c3a365]"
                        fill="none"
                        stroke="#70562e"
                        strokeOpacity=".65"
                    >
                        <rect x="14" y="6" width="14" height="20" rx="4" />
                        <path d="M0 11H14M0 21H14M28 11H42M28 21H42M10 0L16 7M32 0L26 7M10 32L16 25M32 32L26 25" />
                    </svg>
                    <p className="flex items-center gap-[4cqw] font-mono text-[5.5cqw] leading-none tracking-[.06em] tabular-nums">
                        <span className="sr-only">{t("cards.number")} </span>
                        <span aria-hidden="true" className="text-[4.6cqw] tracking-[.1em]">
                            •••• •••• ••••
                        </span>
                        {card.last4}
                    </p>
                </div>
                <div className="flex items-end gap-[7cqw] text-[4cqw] leading-tight font-semibold">
                    <div>
                        <p className="mb-1 text-[max(0.6875rem,3cqw)] font-medium text-white/80">
                            {t("cards.expiryYear")}
                        </p>
                        {card.expYear ?? "—"}
                    </div>
                    <div>
                        <p className="mb-1 text-[max(0.6875rem,3cqw)] font-medium text-white/80">
                            {t("team.currency")}
                        </p>
                        {card.currency.toUpperCase()}
                    </div>
                    <span
                        className={cn(
                            "ml-auto text-[4.5cqw] font-black uppercase",
                            card.brand.toLowerCase() === "visa" &&
                                "text-[7cqw] leading-none tracking-tighter italic",
                        )}
                    >
                        <span className="sr-only">{t("team.brand")} </span>
                        {card.brand}
                    </span>
                </div>
            </div>
        </div>
    );
}

export function CardOverview({ card, accountId }: { card: Card; accountId: string }) {
    const { can } = useAccountPermissions(accountId);
    const { t } = useI18n();

    return (
        <div className="mx-auto w-full max-w-md min-w-0">
            <CardFace card={card} />
            <div className="mt-5 divide-y">
                <CardRelationLink
                    accountId={accountId}
                    card={card}
                    relation="cardholder"
                    detail={{
                        icon: UserRound,
                        label: t("team.cardholder"),
                        canOpen: can("account.cardholders.manage"),
                        note: card.cardHolder.user?.id !== card.user.id && (
                            <>
                                {t("cards.assignedTo")} {cardholderName(card.user)}
                            </>
                        ),
                    }}
                />
                <CardRelationLink
                    accountId={accountId}
                    card={card}
                    relation="wallet"
                    detail={{
                        icon: Wallet,
                        label: t("team.wallet"),
                        canOpen: can("account.wallets.view"),
                    }}
                />
            </div>
        </div>
    );
}
