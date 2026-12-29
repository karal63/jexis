import { Clock3, Gauge, Plus, SlidersHorizontal } from "lucide-react";
import { useId } from "react";
import {
    useCardSpendingLimitUsageQuery,
    type Card,
    type CardKey,
    type SpendingLimitUsage,
} from "@/features/cards/cardsApi";
import { formatCardAmount } from "@/features/cards/cardLabels";
import { useI18n } from "@/shared/i18n/useI18n";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";

export function LimitBar({
    usage,
    usedText,
    label,
    warnNearLimit = false,
}: {
    usage: SpendingLimitUsage & { postedAmount: number; pendingAmount: number };
    usedText: string;
    label: string;
    warnNearLimit?: boolean;
}) {
    const { amount, postedAmount, pendingAmount } = usage;
    const used = postedAmount + pendingAmount;
    const overLimit = used > amount;
    const percent = amount > 0 ? Math.min((used / amount) * 100, 100) : 100;
    const postedPercent = amount > 0 ? Math.min((postedAmount / amount) * 100, 100) : 100;
    return (
        <div
            role="progressbar"
            aria-label={label}
            aria-valuenow={percent}
            aria-valuetext={usedText}
            className={cn(
                "flex h-2.5 overflow-hidden rounded-full bg-muted",
                overLimit
                    ? "text-danger"
                    : warnNearLimit && percent >= 90
                      ? "text-amber-600 dark:text-amber-400"
                      : "text-brand-green",
            )}
        >
            <span className="bg-current" style={{ width: `${postedPercent}%` }} />
            <span
                className="bg-current/15 bg-[repeating-linear-gradient(120deg,transparent_0_3px,currentColor_3px_5px)]"
                style={{ width: `${percent - postedPercent}%` }}
            />
        </div>
    );
}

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
        <dd className="space-y-3">
            <p
                className={cn(
                    "font-display text-xl font-bold tracking-tight tabular-nums",
                    overLimit && "text-danger",
                )}
            >
                {overLimit
                    ? t("cards.limitOver", { amount: format(used - amount) })
                    : t("cards.limitRemaining", { amount: format(amount - used) })}
            </p>
            <LimitBar usage={usage} usedText={usedText} label={label} />
            <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-sm tabular-nums">
                <span className="font-medium">{usedText}</span>
                {pendingAmount > 0 && (
                    <span className="text-muted-foreground">
                        {t("cards.limitPending", { amount: format(pendingAmount) })}
                    </span>
                )}
            </div>
            {reset && (
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Clock3 size={14} aria-hidden="true" className="shrink-0" />
                    {t("cards.limitResets", { date: reset })}
                </p>
            )}
        </dd>
    );
}

export function CardSpendingLimits({
    card,
    cardKey,
    onEdit,
}: {
    card: Pick<Card, "currency" | "spendingLimits">;
    cardKey: CardKey;
    onEdit?: () => void;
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
        <section aria-labelledby={headingId} className="min-w-0 space-y-4 wrap-anywhere">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id={headingId} className="font-display text-xl font-bold tracking-tight">
                    {t("cards.limits")}
                </h2>
                {onEdit && limits.length > 0 && (
                    <button
                        type="button"
                        className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 text-sm font-semibold text-brand-leaf underline-offset-4 hover:underline focus-visible:outline-ring"
                        onClick={onEdit}
                    >
                        <SlidersHorizontal size={15} aria-hidden="true" />
                        {t("cards.editLimits")}
                    </button>
                )}
            </div>
            {limits.length ? (
                <dl className="divide-y border-t">
                    {limits.map(({ interval, amount }, index) => {
                        const label = t(`cards.interval.${interval}`);
                        const usage =
                            !isError &&
                            currentData?.find(
                                (entry) => entry.interval === interval && entry.amount === amount,
                            );
                        const progress =
                            usage && usage.postedAmount !== null && usage.pendingAmount !== null
                                ? {
                                      ...usage,
                                      postedAmount: usage.postedAmount,
                                      pendingAmount: usage.pendingAmount,
                                  }
                                : null;
                        return (
                            <div
                                key={`${interval}-${index}`}
                                className={cn(
                                    "py-5 last:pb-0",
                                    progress
                                        ? "space-y-1"
                                        : "flex flex-wrap items-center justify-between gap-2",
                                )}
                            >
                                <dt className="text-sm font-medium text-muted-foreground">
                                    {label}
                                </dt>
                                {progress ? (
                                    <LimitProgress
                                        usage={progress}
                                        currency={card.currency}
                                        label={label}
                                    />
                                ) : (
                                    <dd className="text-lg font-semibold tabular-nums">
                                        {formatCardAmount(amount, card.currency, locale)}
                                    </dd>
                                )}
                            </div>
                        );
                    })}
                </dl>
            ) : (
                <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed px-5 py-10 text-center">
                    <Gauge
                        size={32}
                        strokeWidth={1.5}
                        className="text-brand-leaf"
                        aria-hidden="true"
                    />
                    <p className="text-sm text-muted-foreground">{t("cards.noLimits")}</p>
                    {onEdit && (
                        <Button size="small" variant="secondary" onClick={onEdit}>
                            <Plus size={16} aria-hidden="true" />
                            {t("cards.addLimit")}
                        </Button>
                    )}
                </div>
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
