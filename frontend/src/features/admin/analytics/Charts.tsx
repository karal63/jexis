import { useState } from "react";
import { Activity, CalendarDays, CircleDollarSign, Users } from "lucide-react";
import { useI18n } from "@/shared/i18n/useI18n";
import { useRecordFormat } from "@/features/records/recordFormat";
import { change, chartRows, type Report } from "./model";
import { panel, Sparkline, Trend } from "./Trend";
import { PlanMix } from "./PlanMix";

export function Charts({ report, currency }: { report: Report; currency: string }) {
    const [mode, setMode] = useState<"count" | "volume">("volume");
    const { t, locale } = useI18n();
    const { amount } = useRecordFormat();
    const { current, previous } = report;
    const rows = chartRows(report, currency);
    const metrics = [
        { key: "mrr", icon: CalendarDays, label: t("analytics.mrr") },
        { key: "revenue", icon: CircleDollarSign, label: t("analytics.revenue") },
        { key: "paying", icon: Users, label: t("analytics.paying") },
        { key: "volume", icon: Activity, label: t("analytics.volume") },
    ] as const;
    return (
        <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {metrics.map(({ key, label, icon: Icon }) => {
                    const value = (p: Report["current"]) =>
                        key === "paying"
                            ? p.subscriptions.payingCustomers
                            : (p[key][currency] ?? 0);
                    const format = (n: number) =>
                        key === "paying" || !currency
                            ? n.toLocaleString(locale)
                            : amount({ amount: n, currency }, { currencyDisplay: "code" });
                    const n = value(current),
                        prior = value(previous);
                    return (
                        <section key={key} className={panel + " @container flex flex-col"}>
                            <h2 className="flex min-h-10 items-start justify-between gap-2 text-sm font-medium text-muted-foreground">
                                {label}
                                <Icon size={17} className="shrink-0 text-brand-leaf" aria-hidden />
                            </h2>
                            <p className="mt-1 text-[clamp(1.125rem,10cqw,1.5rem)] font-bold tracking-tight wrap-anywhere tabular-nums">
                                {format(n).replaceAll("\u00a0", " ")}
                            </p>
                            <p className="mt-1 mb-auto text-xs text-muted-foreground tabular-nums">
                                <span className="mr-2 font-semibold text-foreground">
                                    {change(n, prior, locale, t)}
                                </span>
                                {t("analytics.vs")} {format(prior)}
                            </p>
                            <Sparkline rows={rows} metric={key} />
                        </section>
                    );
                })}
            </div>
            <div className="grid gap-4 xl:grid-cols-[minmax(0,1.8fr)_minmax(20rem,1fr)]">
                <Trend
                    title={t("analytics.revenueOverview")}
                    kind="revenue"
                    rows={rows}
                    currency={currency}
                    series={[{ key: "revenue", label: t("analytics.revenue") }]}
                />
                <PlanMix {...report} />
            </div>
            <div className="grid gap-4 xl:grid-cols-2">
                <Trend
                    title={t("analytics.growth")}
                    kind="growth"
                    rows={rows}
                    series={[
                        { key: "companies", label: t("analytics.activeCompanies") },
                        { key: "paying", label: t("analytics.paying"), color: "#578db5" },
                    ]}
                />
                <Trend
                    title={t("analytics.health")}
                    kind="health"
                    rows={rows}
                    series={[
                        { key: "active", label: t("team.value.active") },
                        { key: "canceled", label: t("team.value.canceled"), color: "#93a2af" },
                        { key: "pastDue", label: t("analytics.pastDue"), color: "#d4a756" },
                    ]}
                />
            </div>
            <Trend
                title={t("analytics.transactions")}
                kind="transactions"
                rows={rows}
                series={[
                    {
                        key: mode,
                        label: t(mode === "volume" ? "analytics.volume" : "analytics.count"),
                    },
                ]}
                currency={mode === "volume" ? currency : undefined}
                controls={
                    <div
                        role="group"
                        aria-label={t("analytics.transactions")}
                        className="flex rounded-lg bg-muted p-1"
                    >
                        {(["volume", "count"] as const).map((key) => (
                            <button
                                type="button"
                                key={key}
                                aria-pressed={key === mode}
                                className="rounded-md px-3 py-1.5 text-xs font-medium text-muted-foreground aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-sm"
                                onClick={() => setMode(key)}
                            >
                                {t(key === "volume" ? "analytics.volumeTab" : "analytics.countTab")}
                            </button>
                        ))}
                    </div>
                }
            />
        </>
    );
}
