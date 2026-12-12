import { useId } from "react";
import {
    useCardSpendingLimitUsageQuery,
    type Card,
    type CardKey,
    type SpendingLimitUsage,
} from "@/features/cards/cardsApi";
import { formatCardAmount } from "@/features/cards/cardLabels";
import { useI18n } from "@/shared/i18n/useI18n";
import { Button } from "@/shared/ui/button";

function LimitProgress({
    usage,
    currency,
    label,
}: {
    usage: SpendingLimitUsage & { postedAmount: number; pendingAmount: number };
    currency: string;
    label: string;
}) {
    const { t, locale } = useI18n();
    const { amount, postedAmount, pendingAmount, resetsAt } = usage;
    const used = postedAmount + pendingAmount;
    const overLimit = used > amount;
    const percent = amount > 0 ? Math.min((used / amount) * 100, 100) : 100;
    const postedPercent = amount > 0 ? Math.min((postedAmount / amount) * 100, 100) : 100;
    const format = (value: number) => formatCardAmount(value, currency, locale);
    const usedText = t("cards.limitUsed", { used: format(used), limit: format(amount) });
    const reset =
        resetsAt &&
        new Intl.DateTimeFormat(locale, {
            month: "short",
            day: "numeric",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            timeZone: "UTC",
            timeZoneName: "short",
        }).format(new Date(resetsAt));

    return (
        <dd className="space-y-2">
            <p className="text-sm font-medium tabular-nums">{usedText}</p>
            <div
                role="progressbar"
                aria-label={label}
                aria-valuenow={percent}
                aria-valuetext={usedText}
                className="flex h-2 overflow-hidden rounded-full bg-muted"
            >
                <span
                    className={overLimit ? "bg-danger" : "bg-brand-green"}
                    style={{ width: `${postedPercent}%` }}
                />
                <span
                    className={overLimit ? "bg-danger/40" : "bg-brand-green/40"}
                    style={{ width: `${percent - postedPercent}%` }}
                />
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground tabular-nums">
                <span className={overLimit ? "font-medium text-danger" : undefined}>
                    {overLimit
                        ? t("cards.limitOver", { amount: format(used - amount) })
                        : t("cards.limitRemaining", { amount: format(amount - used) })}
                </span>
                {pendingAmount > 0 && (
                    <span>{t("cards.limitPending", { amount: format(pendingAmount) })}</span>
                )}
                {reset && <span>{t("cards.limitResets", { date: reset })}</span>}
            </div>
        </dd>
    );
}

export function CardSpendingLimits({
    card,
    cardKey,
}: {
    card: Pick<Card, "currency" | "spendingLimits">;
    cardKey: CardKey;
}) {
    const { t, locale } = useI18n();
    const headingId = useId();
    const limits = card.spendingLimits ?? [];
    const hasUsage = limits.some(({ interval }) => interval !== "per_authorization");
    const { currentData, isFetching, isError, refetch } = useCardSpendingLimitUsageQuery(cardKey, {
        skip: !hasUsage,
        refetchOnMountOrArgChange: true,
        refetchOnFocus: true,
        pollingInterval: 30000,
        skipPollingIfUnfocused: true,
    });

    return (
        <section aria-labelledby={headingId} className="space-y-3 rounded-lg border bg-card p-5">
            <h2 id={headingId} className="font-display text-lg font-semibold">
                {t("cards.limits")}
            </h2>
            {limits.length ? (
                <dl className="divide-y">
                    {limits.map(({ interval, amount }, index) => {
                        const label = t(`cards.interval.${interval}`);
                        const usage =
                            !isError &&
                            currentData?.find(
                                (entry) => entry.interval === interval && entry.amount === amount,
                            );
                        const postedAmount = usage ? usage.postedAmount : null;
                        const pendingAmount = usage ? usage.pendingAmount : null;
                        return (
                            <div
                                key={`${interval}-${index}`}
                                className="space-y-1.5 py-3 last:pb-0"
                            >
                                <dt className="text-sm text-muted-foreground">{label}</dt>
                                {usage && postedAmount !== null && pendingAmount !== null ? (
                                    <LimitProgress
                                        usage={{ ...usage, postedAmount, pendingAmount }}
                                        currency={card.currency}
                                        label={label}
                                    />
                                ) : (
                                    <dd className="text-sm font-medium tabular-nums">
                                        {formatCardAmount(amount, card.currency, locale)}
                                    </dd>
                                )}
                            </div>
                        );
                    })}
                </dl>
            ) : (
                <p className="text-sm text-muted-foreground">{t("cards.noLimits")}</p>
            )}
            {hasUsage && isFetching && !currentData && (
                <p role="status" className="text-sm text-muted-foreground">
                    {t("cards.limitUsageLoading")}
                </p>
            )}
            {hasUsage && isError && (
                <div className="flex flex-wrap items-center gap-3">
                    <p role="status" className="text-sm text-muted-foreground">
                        {t("cards.limitUsageUnavailable")}
                    </p>
                    <Button variant="secondary" size="small" onClick={() => refetch()}>
                        {t("accounts.retry")}
                    </Button>
                </div>
            )}
        </section>
    );
}
