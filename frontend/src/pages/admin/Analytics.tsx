import { useState } from "react";
import { Activity, CalendarDays, CircleDollarSign, RefreshCw, Users } from "lucide-react";
import { useAdminRead } from "@/features/admin/access";
import { ReadState } from "@/features/admin/company";
import { useRecordFormat } from "@/features/records/recordFormat";
import { useI18n } from "@/shared/i18n/useI18n";
import { Button } from "@/shared/ui/button";

type Range = { from: string; to: string };
type Totals = Record<string, number>;
type Period = Range & {
    counts: {
        newCompanies: number;
        activeCompanies: number;
        failedPayments: number;
        transactions: number;
        declines: number;
        refunds: number;
        disputes: number;
    };
    subscriptions: { active: number; canceled: number; pastDue: number; payingCustomers: number };
    plans: Totals;
    mrr: Totals;
    revenue: Totals;
    volume: Totals;
};
type Report = { current: Period; previous: Period };

const day = 86_400_000;
const today = () => new Date().toISOString().slice(0, 10);
function recent(days: number) {
    const to = today();
    return { from: new Date(Date.parse(to) - (days - 1) * day).toISOString().slice(0, 10), to };
}
function keys(a: Totals, b: Totals) {
    return [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
}

function Change({ current, previous }: { current: number; previous: number }) {
    const { locale, t } = useI18n();
    if (previous === 0) return current ? t("analytics.new") : "—";
    return new Intl.NumberFormat(locale, {
        style: "percent",
        signDisplay: "exceptZero",
        maximumFractionDigits: 1,
    }).format((current - previous) / previous);
}

const panel = "min-w-0 overflow-x-auto rounded-xl border border-border bg-card p-5";
function Breakdown({ title, rows }: { title: string; rows: [string, number, number][] }) {
    const { t, locale } = useI18n();
    return (
        <section className={panel}>
            <h2 className="font-display text-lg font-bold">{title}</h2>
            <table className="mt-3 w-full min-w-72 text-right text-sm tabular-nums">
                <thead className="text-xs text-muted-foreground">
                    <tr>
                        <th className="text-left">{t("analytics.metric")}</th>
                        <th>{t("analytics.current")}</th>
                        <th>{t("analytics.previous")}</th>
                        <th>{t("analytics.change")}</th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map(([label, current, previous]) => (
                        <tr className="border-b border-border last:border-0" key={label}>
                            <th scope="row" className="py-3 pr-2 text-left font-normal">
                                {label}
                            </th>
                            <td className="font-semibold">{current.toLocaleString(locale)}</td>
                            <td className="pl-2 text-muted-foreground">
                                {previous.toLocaleString(locale)}
                            </td>
                            <td className="pl-2">
                                <Change current={current} previous={previous} />
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </section>
    );
}

function Results({ current, previous }: Report) {
    const { t, locale } = useI18n();
    const { amount, calendarDate } = useRecordFormat();
    const range = ({ from, to }: Range) => calendarDate(from) + " – " + calendarDate(to);
    const c = current.counts,
        p = previous.counts;
    const s = current.subscriptions,
        b = previous.subscriptions;
    const plans = keys(current.plans, previous.plans).sort(
        (a, b) => (current.plans[b] ?? 0) - (current.plans[a] ?? 0),
    );
    const metrics = [
        { key: "mrr", icon: CalendarDays, label: t("analytics.mrr") },
        { key: "revenue", icon: CircleDollarSign, label: t("analytics.revenue") },
        { key: "paying", icon: Users, label: t("analytics.paying") },
        { key: "volume", icon: Activity, label: t("analytics.volume") },
    ] as const;
    return (
        <>
            <p className="text-sm text-muted-foreground">
                <strong className="text-foreground">{range(current)}</strong> {t("analytics.vs")}{" "}
                {range(previous)} · UTC
            </p>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {metrics.map(({ key, label, icon: Icon }) => {
                    const a = key === "paying" ? { count: s.payingCustomers } : current[key];
                    const b =
                        key === "paying"
                            ? { count: previous.subscriptions.payingCustomers }
                            : previous[key];
                    const currencies = keys(a, b);
                    return (
                        <section key={key} className={panel + " @container"}>
                            <h2 className="flex min-h-10 items-start justify-between gap-2 text-sm font-medium text-muted-foreground">
                                {label}
                                <Icon size={17} className="shrink-0 text-brand-leaf" aria-hidden />
                            </h2>
                            {!currencies.length && (
                                <p className="mt-3 text-[clamp(1.125rem,10cqw,1.5rem)] font-bold">
                                    0
                                </p>
                            )}
                            {currencies.map((currency) => {
                                const format = (n: number) =>
                                    currency === "count"
                                        ? n.toLocaleString(locale)
                                        : amount(
                                              { amount: n, currency },
                                              { currencyDisplay: "code" },
                                          );
                                const value = a[currency] ?? 0,
                                    prior = b[currency] ?? 0;
                                return (
                                    <div key={currency} className="mt-3 space-y-1 tabular-nums">
                                        <p className="text-[clamp(1.125rem,10cqw,1.5rem)] font-bold tracking-tight wrap-anywhere">
                                            {format(value).replaceAll("\u00a0", " ")}
                                        </p>
                                        <p className="text-xs text-muted-foreground">
                                            <span className="mr-2 font-semibold text-foreground">
                                                <Change current={value} previous={prior} />
                                            </span>
                                            {t("analytics.vs")} {format(prior)}
                                        </p>
                                    </div>
                                );
                            })}
                        </section>
                    );
                })}
            </div>
            <div className="grid gap-4 xl:grid-cols-2">
                <Breakdown
                    title={t("analytics.customers")}
                    rows={[
                        [t("analytics.newCompanies"), c.newCompanies, p.newCompanies],
                        [t("analytics.activeCompanies"), c.activeCompanies, p.activeCompanies],
                        [t("analytics.paying"), s.payingCustomers, b.payingCustomers],
                        [t("analytics.failed"), c.failedPayments, p.failedPayments],
                    ]}
                />
                <Breakdown
                    title={t("billing.allSubscriptions")}
                    rows={[
                        [t("team.value.active"), s.active, b.active],
                        [t("team.value.canceled"), s.canceled, b.canceled],
                        [t("analytics.pastDue"), s.pastDue, b.pastDue],
                    ]}
                />
                <Breakdown
                    title={t("analytics.transactions")}
                    rows={[
                        [t("analytics.count"), c.transactions, p.transactions],
                        [t("analytics.declines"), c.declines, p.declines],
                        [t("analytics.refunds"), c.refunds, p.refunds],
                        [t("analytics.disputes"), c.disputes, p.disputes],
                    ]}
                />
                <section className={panel}>
                    <h2 className="font-display text-lg font-bold">{t("analytics.plans")}</h2>
                    {plans.length === 0 && (
                        <p className="mt-3 text-sm text-muted-foreground">
                            {t("analytics.noPlans")}
                        </p>
                    )}
                    {plans.map((name) => {
                        const value = current.plans[name] ?? 0;
                        const share = s.active ? value / s.active : 0;
                        return (
                            <div key={name} className="mt-4 text-sm">
                                <div className="mb-1.5 flex flex-wrap justify-between gap-2">
                                    <span className="wrap-anywhere">{name}</span>
                                    <span className="tabular-nums">
                                        {value} (
                                        {share.toLocaleString(locale, {
                                            style: "percent",
                                            maximumFractionDigits: 1,
                                        })}
                                        )
                                        <span className="ml-2 text-muted-foreground">
                                            {t("analytics.vs")} {previous.plans[name] ?? 0}
                                        </span>
                                    </span>
                                </div>
                                <div className="h-2 overflow-hidden rounded-full bg-muted">
                                    <div
                                        className="h-full rounded-full bg-brand-leaf"
                                        style={{ width: share * 100 + "%" }}
                                    />
                                </div>
                            </div>
                        );
                    })}
                </section>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">{t("analytics.notes")}</p>
        </>
    );
}

export default function Analytics() {
    const { t } = useI18n();
    const [range, setRange] = useState(() => recent(30));
    const [draft, setDraft] = useState(range);
    const { currentData, error, refetch } = useAdminRead<Report>(
        "/admin/analytics?" + new URLSearchParams(range),
    );
    const days = (Date.parse(draft.to) - Date.parse(draft.from)) / day + 1;
    const valid = days >= 1 && days <= 366 && draft.to <= today();
    return (
        <section className="space-y-5">
            <header className="flex items-center justify-between gap-3">
                <h1 className="font-display text-3xl font-bold tracking-tight">
                    {t("analytics.title")}
                </h1>
                <button
                    className="rounded-lg border border-border bg-card p-2 hover:bg-accent"
                    aria-label={t("audit.refresh")}
                    onClick={refetch}
                >
                    <RefreshCw size={16} />
                </button>
            </header>
            <form
                className="flex flex-wrap items-end gap-3"
                onSubmit={(e) => {
                    e.preventDefault();
                    if (valid) setRange(draft);
                }}
            >
                {(["from", "to"] as const).map((field) => (
                    <label key={field} className="grid gap-1 text-xs font-medium">
                        {t(`invoices.${field}`)}
                        <input
                            type="date"
                            required
                            max={today()}
                            value={draft[field]}
                            className="h-10 rounded-lg border border-border bg-card px-3 text-sm"
                            onChange={(e) => setDraft({ ...draft, [field]: e.target.value })}
                        />
                    </label>
                ))}
                <Button size="small" className="h-10" disabled={!valid} type="submit">
                    {t("analytics.apply")}
                </Button>
                <div className="flex flex-wrap gap-2">
                    {[7, 30, 90].map((days) => (
                        <Button
                            key={days}
                            size="small"
                            variant="secondary"
                            className="h-10"
                            onClick={() => {
                                const next = recent(days);
                                setRange(next);
                                setDraft(next);
                            }}
                        >
                            {t("analytics.days", { days })}
                        </Button>
                    ))}
                </div>
            </form>
            {!valid && (
                <p role="alert" className="text-sm text-danger">
                    {t("analytics.invalid")}
                </p>
            )}
            {currentData ? (
                <Results {...currentData} />
            ) : (
                <ReadState error={error} refetch={refetch} />
            )}
        </section>
    );
}
