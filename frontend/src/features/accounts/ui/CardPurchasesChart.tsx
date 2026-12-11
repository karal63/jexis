import { useState } from "react";
import { useRecordFormat } from "@/features/records/recordFormat";
import { useI18n } from "@/shared/i18n/useI18n";
import type { PurchaseDay } from "../api/accountOverviewApi";

export function CardPurchasesChart({ days, currency }: { days: PurchaseDay[]; currency: string }) {
    const { locale } = useI18n();
    const { amount } = useRecordFormat();
    const [focused, setFocused] = useState<number | null>(null);
    const [hovered, setHovered] = useState<number | null>(null);
    const last = days.length - 1;
    const selected = hovered ?? focused ?? last;
    const dateFormat = new Intl.DateTimeFormat(locale, {
        month: "short",
        day: "numeric",
        timeZone: "UTC",
    });
    const formatDay = (day: PurchaseDay) => dateFormat.format(new Date(day.date));
    const formatAmount = (day: PurchaseDay) => amount({ amount: day.amount, currency });
    const max = Math.max(1, ...days.map((day) => Number(day.amount)));

    return (
        <div className="mt-3">
            <p aria-hidden="true" className="mb-1 flex flex-wrap justify-between gap-x-2 text-xs">
                <span className="text-muted-foreground">{formatDay(days[selected])}</span>
                <span className="font-medium tabular-nums">{formatAmount(days[selected])}</span>
            </p>
            <div
                className="flex h-24 gap-0.5 border-b sm:gap-1"
                onMouseLeave={() => setHovered(null)}
            >
                {days.map((day, index) => (
                    <button
                        key={day.date}
                        type="button"
                        aria-label={`${formatDay(day)}, ${formatAmount(day)}`}
                        tabIndex={index === (focused ?? last) ? 0 : -1}
                        onFocus={() => {
                            setFocused(index);
                            setHovered(null);
                        }}
                        onMouseEnter={() => setHovered(index)}
                        onKeyDown={(event) => {
                            const next = {
                                ArrowLeft: Math.max(0, index - 1),
                                ArrowRight: Math.min(last, index + 1),
                                Home: 0,
                                End: last,
                            }[event.key];
                            if (next === undefined) return;
                            event.preventDefault();
                            const bar = event.currentTarget.parentElement?.children.item(next);
                            if (bar instanceof HTMLButtonElement) bar.focus();
                        }}
                        className="flex min-w-0 flex-1 items-end rounded-t-sm focus-visible:outline-2 focus-visible:outline-ring"
                    >
                        <span
                            aria-hidden="true"
                            className={`min-h-0.5 w-full rounded-t-sm ${index === selected ? "bg-brand-green" : "bg-brand-leaf/45"}`}
                            style={{ height: `${(Number(day.amount) / max) * 100}%` }}
                        />
                    </button>
                ))}
            </div>
            <div
                aria-hidden="true"
                className="mt-1 flex justify-between text-xs text-muted-foreground"
            >
                <span>{formatDay(days[0])}</span>
                <span>{formatDay(days[last])}</span>
            </div>
        </div>
    );
}
