import { useId, type ReactNode } from "react";
import {
    Area,
    Bar,
    CartesianGrid,
    ComposedChart,
    Line,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from "recharts";
import { useI18n } from "@/shared/i18n/useI18n";
import { useRecordFormat } from "@/features/records/recordFormat";
import { minorUnitDigits } from "@/features/cards/cardLabels";
import { change, type ChartRow, type Metric, type Range } from "./model";

const leaf = "var(--brand-leaf)";
const comparison = "var(--muted-foreground)";
export const panel = "min-w-0 rounded-xl border border-border bg-card p-5";
export const tooltip =
    "max-w-64 rounded-lg border border-border bg-popover p-3 text-xs text-popover-foreground shadow-lg tabular-nums";

type Series = { key: Metric; label: string; color?: string };
type Props = {
    title: string;
    rows: ChartRow[];
    series: Series[];
    kind: "revenue" | "growth" | "health" | "transactions";
    currency?: string;
    controls?: ReactNode;
};

function Legend({
    label,
    color = leaf,
    dashed = false,
}: {
    label: string;
    color?: string;
    dashed?: boolean;
}) {
    return (
        <span className="inline-flex items-center gap-1.5">
            <span
                aria-hidden
                className={dashed ? "w-5 border-t-2 border-dashed" : "size-2.5 rounded-sm"}
                style={dashed ? { borderColor: color } : { backgroundColor: color }}
            />
            {label}
        </span>
    );
}

function Details({
    row,
    series,
    currency,
}: {
    row: ChartRow;
    series: Series[];
    currency?: string;
}) {
    const { t, locale } = useI18n();
    const { amount, calendarDate } = useRecordFormat();
    const date = ({ from, to }: Range) =>
        from === to ? calendarDate(to) : calendarDate(from) + " – " + calendarDate(to);
    const format = (n: number) =>
        currency
            ? amount({ amount: n, currency }, { currencyDisplay: "code" })
            : n.toLocaleString(locale);
    return (
        <div className={tooltip} role="status">
            <p className="font-semibold">{date(row)}</p>
            <p className="text-muted-foreground">
                {t("analytics.vs")} {date(row.previous)}
            </p>
            {series.map(({ key, label, color }) => (
                <div className="mt-1.5 border-t border-border pt-1.5" key={key}>
                    <div className="flex items-center justify-between gap-3">
                        <Legend label={label} color={color} />
                        <strong>{change(row[key], row.previous[key], locale, t)}</strong>
                    </div>
                    <p className="mt-0.5 flex flex-wrap gap-x-1.5">
                        <strong>{format(row[key])}</strong>
                        <span className="text-muted-foreground">
                            {t("analytics.vs")} {format(row.previous[key])}
                        </span>
                    </p>
                </div>
            ))}
        </div>
    );
}

export function Trend({ title, rows, series, kind, currency, controls }: Props) {
    const { locale, t } = useI18n();
    const id = useId();
    const short = new Intl.DateTimeFormat(locale, {
        timeZone: "UTC",
        month: "short",
        day: "numeric",
    });
    const compact = new Intl.NumberFormat(locale, {
        notation: "compact",
        maximumFractionDigits: 2,
    });
    const scale = currency ? 10 ** minorUnitDigits(currency) : 1;
    const dots = rows.length === 1 ? { r: 4 } : false;
    const bars = kind === "health" || kind === "transactions";
    const total: Series = {
        key: "healthTotal",
        label: t("analytics.shownTotal"),
        color: comparison,
    };
    const previous = kind === "health" ? [total] : series;
    const details = kind === "health" ? [...series, total] : series;
    const label = kind === "health" ? t("analytics.previousTotal") : t("analytics.previous");
    return (
        <section aria-labelledby={id} className={panel}>
            <header className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-lg font-bold" id={id}>
                    {title}
                </h2>
                {controls}
            </header>
            <div className="mt-2 mb-5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                {series.map(({ key, label, color }) => (
                    <Legend
                        key={key}
                        color={color}
                        label={currency ? label + " · " + currency : label}
                    />
                ))}
                <Legend dashed color={comparison} label={label} />
            </div>
            <ResponsiveContainer width="100%" height={238}>
                <ComposedChart
                    data={rows}
                    margin={{ top: 8, right: 14, left: 0, bottom: 0 }}
                    accessibilityLayer
                    title={title}
                >
                    <defs>
                        <linearGradient id={id + "-wash"} x1="0" x2="0" y1="0" y2="1">
                            <stop offset="0%" stopColor={leaf} stopOpacity={0.19} />
                            <stop offset="100%" stopColor={leaf} stopOpacity={0.01} />
                        </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 4" />
                    <XAxis
                        dataKey="from"
                        tickFormatter={(date) => short.format(new Date(date))}
                        interval="preserveStartEnd"
                        minTickGap={24}
                        tickLine={false}
                        axisLine={false}
                        tickMargin={10}
                        tick={{ fill: comparison, fontSize: 11 }}
                    />
                    <YAxis
                        tickFormatter={(value) => compact.format(value / scale)}
                        width={50}
                        tickCount={5}
                        axisLine={false}
                        tickLine={false}
                        allowDecimals={false}
                        tick={{ fill: comparison, fontSize: 11 }}
                    />
                    <Tooltip
                        isAnimationActive={false}
                        cursor={{
                            stroke: "var(--ring)",
                            strokeDasharray: "3 3",
                            fill: "var(--muted)",
                            fillOpacity: 0.45,
                        }}
                        content={({ active, activeIndex }) => {
                            const row = rows[Number(activeIndex)];
                            return active && row ? (
                                <Details row={row} series={details} currency={currency} />
                            ) : null;
                        }}
                    />
                    {kind === "revenue" && (
                        <Area
                            dataKey="revenue"
                            type="linear"
                            stroke={leaf}
                            strokeWidth={2.5}
                            dot={dots}
                            fill={`url(#${id}-wash)`}
                            isAnimationActive={false}
                        />
                    )}
                    {kind === "growth" &&
                        series.map(({ key, color }) => (
                            <Line
                                key={key}
                                dataKey={key}
                                stroke={color ?? leaf}
                                strokeWidth={2.5}
                                dot={dots}
                                isAnimationActive={false}
                            />
                        ))}
                    {bars &&
                        series.map(({ key, color }, index) => (
                            <Bar
                                key={key}
                                dataKey={key}
                                stackId="current"
                                fill={color ?? leaf}
                                maxBarSize={40}
                                radius={index === series.length - 1 ? [4, 4, 0, 0] : 0}
                                isAnimationActive={false}
                            />
                        ))}
                    {/* Outline the comparison where it crosses dark bars. */}
                    {bars && (
                        <Line
                            dataKey={`previous.${previous[0].key}`}
                            stroke="var(--card)"
                            strokeWidth={4}
                            strokeDasharray="5 5"
                            activeDot={false}
                            dot={false}
                            tooltipType="none"
                            isAnimationActive={false}
                        />
                    )}
                    {previous.map(({ key, color }) => (
                        <Line
                            key={key}
                            dataKey={`previous.${key}`}
                            stroke={kind === "growth" ? (color ?? leaf) : comparison}
                            strokeOpacity={bars ? 1 : 0.75}
                            strokeWidth={1.8}
                            strokeDasharray="5 5"
                            dot={dots}
                            isAnimationActive={false}
                        />
                    ))}
                </ComposedChart>
            </ResponsiveContainer>
        </section>
    );
}

// Small, decorative paths avoid mounting another chart and resize observer for each KPI.
export function Sparkline({ rows, metric }: { rows: ChartRow[]; metric: Metric }) {
    const id = useId();
    const values = rows.map((row) => row[metric]);
    const low = Math.min(...values),
        high = Math.max(...values);
    if (values.length < 2) return null;
    const points = values
        .map(
            (value, i) =>
                `${(100 * i) / (values.length - 1)},${high === low ? 20 : 36 - (32 * (value - low)) / (high - low)}`,
        )
        .join(" ");
    return (
        <svg
            aria-hidden
            className="mt-3 h-10 w-full text-brand-leaf"
            viewBox="0 0 100 40"
            preserveAspectRatio="none"
        >
            <defs>
                <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0" stopColor="currentColor" stopOpacity=".17" />
                    <stop offset="1" stopColor="currentColor" stopOpacity="0" />
                </linearGradient>
            </defs>
            <polygon points={`0,40 ${points} 100,40`} fill={`url(#${id})`} />
            <polyline
                points={points}
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                vectorEffect="non-scaling-stroke"
                strokeLinejoin="round"
            />
        </svg>
    );
}
