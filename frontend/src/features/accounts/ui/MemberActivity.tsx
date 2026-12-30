import { useState } from "react";
import { Link } from "react-router-dom";
import { useRecordFormat } from "@/features/records/recordFormat";
import { transactionTitle } from "@/features/transactions/transactionLabels";
import type { AccountTransaction } from "@/features/transactions/transactionsApi";
import { useI18n } from "@/shared/i18n/useI18n";
import { cn } from "@/shared/lib/utils";

const tones = [
    "bg-emerald-500/10 text-brand-leaf",
    "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300",
    "bg-orange-500/10 text-orange-800 dark:text-orange-300",
    "bg-violet-500/10 text-violet-700 dark:text-violet-300",
];

export function MemberActivity({
    items,
    directory,
}: {
    items: AccountTransaction[];
    directory: string;
}) {
    const { locale } = useI18n();
    const { t, amount, value } = useRecordFormat();
    const [now] = useState(() => new Date());
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    const day = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });
    const time = new Intl.DateTimeFormat(locale, { timeStyle: "short" });
    const groups = new Map<string, AccountTransaction[]>();
    for (const item of items) {
        const date = new Date(item.createdAt);
        const label =
            date.toDateString() === now.toDateString()
                ? t("overview.today")
                : date.toDateString() === yesterday.toDateString()
                  ? t("overview.yesterday")
                  : day.format(date);
        const group = groups.get(label);
        if (group) group.push(item);
        else groups.set(label, [item]);
    }
    return (
        <div className="divide-y">
            {Array.from(groups, ([label, rows]) => (
                <div key={label} className="py-3 first:pt-0 last:pb-0">
                    <h3 className="mb-1 text-xs font-medium text-muted-foreground">{label}</h3>
                    <ul>
                        {rows.map((row) => {
                            const name = transactionTitle(t, row);
                            const initials = name
                                .split(/\s+/)
                                .slice(0, 2)
                                .map((word) => word[0])
                                .join("")
                                .toLocaleUpperCase(locale);
                            const credit = row.direction === "CREDIT" && row.status === "COMPLETED";
                            return (
                                <li key={row.id}>
                                    <Link
                                        to={`${directory}/${row.id}`}
                                        className="flex items-center gap-3 rounded-xl py-3 text-sm hover:bg-accent/60"
                                    >
                                        <span
                                            aria-hidden="true"
                                            className={cn(
                                                "grid size-10 shrink-0 place-items-center rounded-xl text-xs font-bold",
                                                tones[name.charCodeAt(0) % tones.length],
                                            )}
                                        >
                                            {initials}
                                        </span>
                                        <span className="min-w-0 flex-1 wrap-anywhere">
                                            <span className="block font-semibold">{name}</span>
                                            <span className="block pt-0.5 text-xs text-muted-foreground">
                                                {row.wallet.name}
                                                {row.card && ` · •••• ${row.card.last4}`}
                                            </span>
                                        </span>
                                        <span className="max-w-1/2 text-right wrap-anywhere">
                                            <span
                                                className={cn(
                                                    "block font-semibold tabular-nums",
                                                    credit && "text-brand-leaf",
                                                )}
                                            >
                                                {amount(row, { signDisplay: "exceptZero" })}
                                            </span>
                                            <span className="block pt-0.5 text-xs text-muted-foreground">
                                                {row.status !== "COMPLETED" ? (
                                                    value(row.status)
                                                ) : row.type === "CARD_REFUND" ? (
                                                    value(row.type)
                                                ) : (
                                                    <time dateTime={row.createdAt}>
                                                        {time.format(new Date(row.createdAt))}
                                                    </time>
                                                )}
                                            </span>
                                        </span>
                                    </Link>
                                </li>
                            );
                        })}
                    </ul>
                </div>
            ))}
        </div>
    );
}
