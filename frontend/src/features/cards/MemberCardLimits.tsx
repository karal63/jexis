import { useId } from "react";
import { useI18n } from "@/shared/i18n/useI18n";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { LimitBar } from "./CardSpendingLimits";
import { formatCardAmount } from "./cardLabels";
import {
    useCardSpendingLimitUsageQuery,
    type Card,
    type SpendingLimit,
    type SpendingLimitUsage,
} from "./cardsApi";

const order = ["daily", "weekly", "monthly", "yearly", "all_time", "per_authorization"];

function remaining(limit: SpendingLimitUsage) {
    if (limit.interval === "per_authorization") return limit.amount;
    if (limit.postedAmount === null || limit.pendingAmount === null) return null;
    return limit.amount - limit.postedAmount - limit.pendingAmount;
}

export function MemberCardLimits({ accountId, card }: { accountId: string; card: Card }) {
    const { t, locale } = useI18n();
    const heading = useId();
    const { currentData, isError, refetch } = useCardSpendingLimitUsageQuery(
        { accountId, cardId: card.id, personal: true },
        {
            refetchOnMountOrArgChange: true,
            refetchOnFocus: true,
            refetchOnReconnect: true,
            pollingInterval: 30000,
            skipPollingIfUnfocused: true,
        },
    );
    // A refresh can add or remove limits while the card list stays mounted.
    const usage = isError ? undefined : currentData;
    const limits = [...(usage ?? card.spendingLimits ?? [])].sort(
        (a, b) => order.indexOf(a.interval) - order.indexOf(b.interval),
    );
    const balances = usage?.map(remaining);
    const next =
        card.status === "active" && balances?.length && balances.every((v) => v !== null)
            ? Math.max(0, Math.min(...balances))
            : null;
    const format = (amount: number) => formatCardAmount(amount, card.currency, locale);
    return (
        <section aria-labelledby={heading} className="space-y-3 wrap-anywhere">
            <h3 id={heading} className="sr-only">
                {t("cards.limits")}
            </h3>
            {limits.length ? (
                <dl className="divide-y">
                    {limits.map((limit) => (
                        <MemberLimitRow
                            key={limit.interval}
                            limit={limit}
                            currency={card.currency}
                        />
                    ))}
                    {next !== null && limits.length > 1 && (
                        <div className="flex flex-wrap justify-between gap-2 pt-3 text-sm font-medium">
                            <dt>{t("overview.nextPurchase")}</dt>
                            <dd className="font-bold text-brand-leaf tabular-nums">
                                {t("overview.upTo", { amount: format(next) })}
                            </dd>
                        </div>
                    )}
                </dl>
            ) : (
                usage && <p className="pt-3 text-sm text-muted-foreground">{t("cards.noLimits")}</p>
            )}
            {isError ? (
                <div
                    className="flex flex-wrap items-center gap-2 pt-2 text-sm text-muted-foreground"
                    role="status"
                >
                    {t("cards.limitUsageUnavailable")}
                    <Button size="small" variant="secondary" onClick={() => refetch()}>
                        {t("accounts.retry")}
                    </Button>
                </div>
            ) : (
                !usage && (
                    <p role="status" className="pt-2 text-sm text-muted-foreground">
                        {t("cards.limitUsageLoading")}
                    </p>
                )
            )}
        </section>
    );
}

function MemberLimitRow({
    limit,
    currency,
}: {
    limit: SpendingLimit | SpendingLimitUsage;
    currency: string;
}) {
    const { t, locale } = useI18n();
    const { interval, amount } = limit;
    const format = (amount: number) => formatCardAmount(amount, currency, locale);
    const resetDate = new Intl.DateTimeFormat(locale, {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "UTC",
        hourCycle: "h23",
    });
    const label = t(`cards.interval.${interval}`);
    const entry = "postedAmount" in limit ? limit : null;
    if (
        interval === "per_authorization" ||
        !entry ||
        entry.postedAmount === null ||
        entry.pendingAmount === null
    ) {
        return (
            <div className="flex flex-wrap justify-between gap-2 py-3 text-sm">
                <dt className="font-medium">{label}</dt>
                <dd className="font-semibold tabular-nums">{format(amount)}</dd>
            </div>
        );
    }
    const { postedAmount, pendingAmount, resetsAt } = entry;
    const used = postedAmount + pendingAmount;
    const percent = amount > 0 ? Math.floor((used * 100) / amount) : 100;
    const tone =
        used > amount
            ? "text-danger"
            : percent >= 90
              ? "text-amber-700 dark:text-amber-400"
              : "text-brand-leaf";
    return (
        <div className="space-y-1.5 py-3">
            <dt className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 text-sm font-semibold">
                {label}
                {resetsAt && (
                    <time dateTime={resetsAt} className="text-xs font-normal text-muted-foreground">
                        {t("cards.limitResets", {
                            date: resetDate.format(new Date(resetsAt)) + " UTC",
                        })}
                    </time>
                )}
            </dt>
            <dd className="space-y-2 tabular-nums">
                <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                    <span className="text-xs text-muted-foreground">
                        <strong
                            className={cn(
                                "font-display text-lg font-bold tracking-tight text-foreground",
                                used > amount && "text-danger",
                            )}
                        >
                            {used > amount
                                ? t("cards.limitOver", {
                                      amount: format(used - amount),
                                  })
                                : t("overview.left", {
                                      amount: format(amount - used),
                                  })}
                        </strong>
                        {" / "}
                        {format(amount)}
                    </span>
                    <span className={cn("text-xs font-semibold", tone)}>
                        {t("overview.used", { percent })}
                    </span>
                </div>
                <LimitBar
                    usage={{ ...entry, postedAmount, pendingAmount }}
                    label={label}
                    warnNearLimit
                    usedText={t("cards.limitUsed", {
                        used: format(used),
                        limit: format(amount),
                    })}
                />
                <div className={cn("flex flex-wrap justify-between gap-x-3 gap-y-1 text-xs", tone)}>
                    <span className="flex items-center gap-1.5">
                        <span className="size-2.5 rounded-xs bg-current" />
                        <span className="text-muted-foreground">
                            {t("overview.spent", {
                                amount: format(postedAmount),
                            })}
                        </span>
                    </span>
                    {pendingAmount > 0 && (
                        <span className="flex items-center gap-1.5">
                            <span className="size-2.5 rounded-xs bg-current/15 bg-[repeating-linear-gradient(120deg,transparent_0_3px,currentColor_3px_5px)]" />
                            <span className="text-muted-foreground">
                                {t("overview.pending", {
                                    amount: format(pendingAmount),
                                })}
                            </span>
                        </span>
                    )}
                </div>
            </dd>
        </div>
    );
}
