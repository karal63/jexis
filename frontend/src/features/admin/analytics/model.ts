import type { Locale, Translator } from "@/shared/i18n/en";

export type Range = { from: string; to: string };
type Totals = Record<string, number>;
type Billing = {
    subscriptions: { active: number; canceled: number; pastDue: number; payingCustomers: number };
    mrr: Totals;
    revenue: Totals;
    volume: Totals;
};
type Point = Range & Billing & { activeCompanies: number; transactions: number };
type Period = Range &
    Billing & {
        counts: {
            newCompanies: number;
            activeCompanies: number;
            failedPayments: number;
            transactions: number;
            declines: number;
            refunds: number;
            disputes: number;
        };
        plans: Totals;
        series: Point[];
    };
export type Report = { current: Period; previous: Period; granularity: "DAY" | "WEEK" | "MONTH" };

export function currencies({ current, previous }: Report) {
    const all = new Set<string>();
    const nonZero = new Set<string>();
    for (const period of [current, previous]) {
        for (const point of [period, ...period.series]) {
            for (const totals of [point.revenue, point.mrr, point.volume]) {
                for (const [currency, value] of Object.entries(totals)) {
                    all.add(currency);
                    if (value) nonZero.add(currency);
                }
            }
        }
    }
    // A free plan can introduce a currency with no monetary activity.
    return [...new Set([...nonZero, ...all])];
}

function values(point: Point, currency: string) {
    const { active, pastDue, canceled, payingCustomers } = point.subscriptions;
    return {
        from: point.from,
        to: point.to,
        active,
        pastDue,
        canceled,
        healthTotal: active + pastDue + canceled,
        paying: payingCustomers,
        companies: point.activeCompanies,
        count: point.transactions,
        mrr: point.mrr[currency] ?? 0,
        revenue: point.revenue[currency] ?? 0,
        volume: point.volume[currency] ?? 0,
    };
}

export function chartRows({ current, previous }: Report, currency: string) {
    return current.series.map((point, index) => ({
        ...values(point, currency),
        previous: values(previous.series[index], currency),
    }));
}
export type ChartRow = ReturnType<typeof chartRows>[number];
export type Metric = Exclude<keyof ChartRow, "from" | "to" | "previous">;

export function change(current: number, previous: number, locale: Locale, t: Translator) {
    if (previous === 0) return current ? t("analytics.new") : "—";
    return new Intl.NumberFormat(locale, {
        style: "percent",
        signDisplay: "exceptZero",
        maximumFractionDigits: 1,
    }).format((current - previous) / previous);
}
