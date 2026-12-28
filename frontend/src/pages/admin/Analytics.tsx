import { memo, useState } from "react";
import { RefreshCw } from "lucide-react";
import { useAdminRead } from "@/features/admin/access";
import { ReadState } from "@/features/admin/company";
import { useRecordFormat } from "@/features/records/recordFormat";
import { useI18n } from "@/shared/i18n/useI18n";
import { Button } from "@/shared/ui/button";
import { Charts } from "@/features/admin/analytics/Charts";
import { change, currencies, type Report, type Range } from "@/features/admin/analytics/model";
import { panel } from "@/features/admin/analytics/Trend";

const day = 86_400_000;
const today = () => new Date().toISOString().slice(0, 10);
function recent(days: number) {
    const to = today();
    return { from: new Date(Date.parse(to) - (days - 1) * day).toISOString().slice(0, 10), to };
}
function Breakdown({ title, rows }: { title: string; rows: [string, number, number][] }) {
    const { t, locale } = useI18n();
    return (
        <section className={panel + " overflow-x-auto"}>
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
                            <td className="pl-2">{change(current, previous, locale, t)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </section>
    );
}

const Results = memo(function Results({
    report,
    selected,
    onSelect,
}: {
    report: Report;
    selected: string;
    onSelect: (value: string) => void;
}) {
    const { current, previous } = report;
    const options = currencies(report);
    const currency = options.includes(selected) ? selected : (options[0] ?? "");
    const { t } = useI18n();
    const { calendarDate } = useRecordFormat();
    const range = ({ from, to }: Range) => calendarDate(from) + " – " + calendarDate(to);
    const c = current.counts,
        p = previous.counts;
    const s = current.subscriptions,
        b = previous.subscriptions;
    return (
        <>
            <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
                <p>
                    <strong className="text-foreground">{range(current)}</strong>{" "}
                    {t("analytics.vs")} {range(previous)} · UTC ·{" "}
                    {t(`analytics.${report.granularity}`)}
                </p>
                {options.length > 0 && (
                    <label className="flex items-center gap-2 text-xs font-medium">
                        {t("billing.currency")}
                        <select
                            className="rounded-lg border border-border bg-card px-3 py-2 font-semibold text-foreground"
                            value={currency}
                            onChange={(event) => onSelect(event.target.value)}
                        >
                            {options.map((code) => (
                                <option key={code}>{code}</option>
                            ))}
                        </select>
                    </label>
                )}
            </div>
            <Charts report={report} currency={currency} />
            <div className="grid gap-4 xl:grid-cols-2 2xl:grid-cols-3 [&>section:last-child]:xl:col-span-2 [&>section:last-child]:2xl:col-span-1">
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
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
                {t("analytics.currencyScope")} {t("analytics.notes")}
            </p>
        </>
    );
});

export default function Analytics() {
    const { t } = useI18n();
    const [range, setRange] = useState(() => recent(30));
    const [draft, setDraft] = useState(range);
    const [currency, setCurrency] = useState("");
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
                <Results report={currentData} selected={currency} onSelect={setCurrency} />
            ) : (
                <ReadState error={error} refetch={refetch} />
            )}
        </section>
    );
}
