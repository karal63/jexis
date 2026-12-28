import { Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { useI18n } from "@/shared/i18n/useI18n";
import { change, type Report } from "./model";
import { panel, tooltip } from "./Trend";

const palette = ["var(--brand-leaf)", "#80ad89", "#c5dc96", "#6194af", "#d4a756", "#8583ab"];

export function PlanMix({ current, previous }: Report) {
    const { t, locale } = useI18n();
    const total = current.subscriptions.active;
    const plans = [...new Set([...Object.keys(current.plans), ...Object.keys(previous.plans)])]
        .sort((a, b) => (current.plans[b] ?? 0) - (current.plans[a] ?? 0))
        .map((name, index) => {
            const value = current.plans[name] ?? 0;
            return {
                name,
                value,
                prior: previous.plans[name] ?? 0,
                fill: palette[index] ?? `hsl(${index * 137.5} 32% 56%)`,
                share: (total ? value / total : 0).toLocaleString(locale, {
                    style: "percent",
                    maximumFractionDigits: 1,
                }),
            };
        });
    const slices = plans.filter((p) => p.value > 0);
    return (
        <section className={panel} aria-label={t("analytics.plans")}>
            <h2 className="font-display text-lg font-bold">{t("analytics.plans")}</h2>
            <div className="group/plan relative my-2">
                {total ? (
                    <ResponsiveContainer width="100%" height={180}>
                        <PieChart title={t("analytics.plans")} accessibilityLayer>
                            <Pie
                                data={slices}
                                nameKey="name"
                                dataKey="value"
                                innerRadius={58}
                                outerRadius={80}
                                startAngle={90}
                                endAngle={-270}
                                stroke="var(--card)"
                                strokeWidth={2}
                                isAnimationActive={false}
                            />
                            <Tooltip
                                isAnimationActive={false}
                                content={({ active, activeIndex }) => {
                                    const plan = slices[Number(activeIndex)];
                                    return active && plan ? (
                                        <div className={tooltip} role="status">
                                            <p className="font-semibold wrap-anywhere">
                                                {plan.name}
                                            </p>
                                            <p>
                                                {plan.value.toLocaleString(locale)} · {plan.share}
                                            </p>
                                            <p className="text-muted-foreground">
                                                {t("analytics.vs")}{" "}
                                                {plan.prior.toLocaleString(locale)} ·{" "}
                                                {change(plan.value, plan.prior, locale, t)}
                                            </p>
                                        </div>
                                    ) : null;
                                }}
                            />
                        </PieChart>
                    </ResponsiveContainer>
                ) : (
                    <div className="mx-auto my-6 size-40 rounded-full border-[22px] border-muted" />
                )}
                <div className="pointer-events-none absolute inset-0 grid place-content-center text-center group-has-[[role=status]]/plan:opacity-0">
                    <strong className="text-xl tabular-nums">{total.toLocaleString(locale)}</strong>
                    <span className="text-xs text-muted-foreground">{t("team.value.active")}</span>
                </div>
            </div>
            {!plans.length && (
                <p className="text-center text-sm text-muted-foreground">
                    {t("analytics.noPlans")}
                </p>
            )}
            <ul className="max-h-40 space-y-2 overflow-auto text-xs tabular-nums">
                {plans.map((plan) => (
                    <li key={plan.name} className="flex items-center gap-2">
                        <span
                            className="size-2.5 shrink-0 rounded-sm"
                            style={{ backgroundColor: plan.fill }}
                        />
                        <span className="mr-auto wrap-anywhere">{plan.name}</span>
                        <span className="font-semibold">{plan.value.toLocaleString(locale)}</span>
                        <span className="text-muted-foreground">({plan.share})</span>
                        <span className="text-muted-foreground">
                            {t("analytics.vs")} {plan.prior.toLocaleString(locale)}
                        </span>
                    </li>
                ))}
            </ul>
        </section>
    );
}
