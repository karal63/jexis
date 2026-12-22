import {
    ArrowDown,
    ArrowUp,
    ChevronLeft,
    ChevronRight,
    ChevronDown,
    Search,
    SlidersHorizontal,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { cn } from "@/shared/lib/utils";
import {
    pageSizes,
    type ListOptions,
    type ListPage,
    type useServerList,
} from "@/shared/lib/useServerList";
import { getApiError } from "@/shared/api/apiError";
import { useI18n } from "@/shared/i18n/useI18n";
import { Button } from "./button";

export const listFieldClass =
    "min-h-9 w-full rounded-md border border-border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";

interface ServerListProps<Row> extends ListOptions<Row> {
    label: string;
    empty: string;
    searchPlaceholder?: string;
    toolbar?: ReactNode;
    /** Column IDs in reading order for a two-column layout on narrow screens. */
    stackedOrder?: string[];
    state: ReturnType<typeof useServerList<Row>>;
    result: {
        currentData?: ListPage<Row>;
        isFetching: boolean;
        error?: unknown;
        refetch: () => unknown;
    };
}

function ListToolbar<Row>({
    label,
    searchPlaceholder,
    columns,
    filters = [],
    state,
    compact,
    filterCount,
}: Pick<ServerListProps<Row>, "label" | "searchPlaceholder" | "columns" | "filters" | "state"> & {
    compact: boolean;
    filterCount: number;
}) {
    const { t } = useI18n();
    const [expanded, setExpanded] = useState(false);
    const { query, change, textValue, changeText } = state;
    const dates = filters.filter((filter) => filter.type === "date");
    const fields = filters.filter((filter) => filter.type !== "date");
    const canClear =
        filterCount > 0 ||
        !!query.search ||
        !!textValue("search") ||
        filters.some(({ name, options }) => !options && !!textValue(name));

    return (
        <div role="search" aria-label={label} className="flex flex-wrap items-end gap-2.5">
            <label className={compact ? "min-w-0 flex-1 @3xl/list:min-w-48" : "min-w-48 flex-1"}>
                <span className="sr-only">{t("list.search")}</span>
                <span className="relative block">
                    <Search
                        aria-hidden="true"
                        size={15}
                        className="pointer-events-none absolute top-2.5 left-3 text-muted-foreground"
                    />
                    <input
                        type="search"
                        name="search"
                        value={textValue("search")}
                        onChange={(event) => changeText("search", event.target.value)}
                        placeholder={searchPlaceholder ?? t("list.search")}
                        className={cn(listFieldClass, "pl-9", compact && "bg-card text-ellipsis")}
                    />
                </span>
            </label>
            {compact && (
                <Button
                    variant="secondary"
                    size="small"
                    className="bg-card px-3 @3xl/list:hidden"
                    aria-expanded={expanded}
                    onClick={() => setExpanded(!expanded)}
                >
                    <SlidersHorizontal size={15} aria-hidden="true" />
                    {t("list.filters")}
                    {filterCount > 0 && <span>{`(${filterCount})`}</span>}
                </Button>
            )}
            <div
                className={
                    compact
                        ? cn(
                              "w-full grid-cols-2 gap-2 @3xl/list:contents",
                              expanded ? "grid" : "hidden",
                          )
                        : "contents"
                }
            >
                {fields.map(({ name, label: filterLabel, options }) => (
                    <label
                        key={name}
                        className={cn(
                            "grid gap-1 text-xs font-medium",
                            compact ? "relative min-w-0 @3xl/list:max-w-52" : "max-w-48",
                        )}
                    >
                        <span className={compact ? "sr-only" : undefined}>{filterLabel}</span>
                        {compact && options && (
                            <ChevronDown
                                size={15}
                                aria-hidden="true"
                                className="pointer-events-none absolute top-2.5 right-3 text-muted-foreground"
                            />
                        )}
                        {options ? (
                            <select
                                name={name}
                                value={query[name] ?? ""}
                                onChange={(event) => change({ [name]: event.target.value })}
                                className={cn(
                                    listFieldClass,
                                    compact &&
                                        "min-w-0 cursor-pointer appearance-none bg-card pr-9 @3xl/list:field-sizing-content @3xl/list:w-auto",
                                    compact &&
                                        query[name] &&
                                        "border-brand-leaf/40 text-brand-leaf",
                                )}
                            >
                                <option value="">{compact ? filterLabel : t("list.all")}</option>
                                {options.map(({ value, label }) => (
                                    <option key={value} value={value}>
                                        {label}
                                    </option>
                                ))}
                            </select>
                        ) : (
                            <input
                                name={name}
                                value={textValue(name)}
                                onChange={(event) => changeText(name, event.target.value)}
                                placeholder={compact ? filterLabel : undefined}
                                className={cn(listFieldClass, compact && "bg-card @3xl/list:w-36")}
                            />
                        )}
                    </label>
                ))}
                {dates.length > 0 && (
                    <div className="col-span-2 grid min-w-0 grid-cols-2 gap-2">
                        {dates.map(({ name, label: dateLabel }) => (
                            <label key={name} className="grid min-w-0 gap-1 text-xs font-medium">
                                {dateLabel}
                                <input
                                    type="date"
                                    name={name}
                                    value={query[name] ?? ""}
                                    onChange={(event) => change({ [name]: event.target.value })}
                                    className={cn(listFieldClass, "min-w-0", compact && "bg-card")}
                                />
                            </label>
                        ))}
                    </div>
                )}
                {compact && columns.some((column) => column.sortBy) && (
                    <label className="col-span-2 flex items-center gap-2 text-sm @3xl/list:hidden">
                        <span className="shrink-0">{t("list.sortBy")}</span>
                        <select
                            className={cn(listFieldClass, "min-w-0 bg-card")}
                            value={query.sortBy + ":" + query.sortDirection}
                            onChange={(event) => {
                                const [sortBy, sortDirection] = event.target.value.split(":");
                                change({ sortBy, sortDirection });
                            }}
                        >
                            {columns
                                .filter((column) => column.sortBy)
                                .map(({ sortBy, label }) => (
                                    <optgroup label={label} key={sortBy}>
                                        <option value={sortBy + ":asc"}>{label} ↑</option>
                                        <option value={sortBy + ":desc"}>{label} ↓</option>
                                    </optgroup>
                                ))}
                        </select>
                    </label>
                )}
                {canClear && (
                    <Button
                        size="small"
                        variant="secondary"
                        className={compact ? "@max-3xl/list:col-span-2" : undefined}
                        onClick={() =>
                            change(
                                Object.fromEntries(
                                    ["search", ...filters.map(({ name }) => name)].map((key) => [
                                        key,
                                        undefined,
                                    ]),
                                ),
                            )
                        }
                    >
                        {t("list.clear")}
                    </Button>
                )}
            </div>
        </div>
    );
}

export function ServerList<Row extends { id: string }>({
    label,
    empty,
    toolbar,
    searchPlaceholder,
    stackedOrder,
    columns,
    filters = [],
    state,
    result: { currentData, isFetching, error, refetch },
}: Omit<ServerListProps<Row>, "defaultSort">) {
    const { t, locale } = useI18n();
    const { query, change, hasPendingText } = state;
    const filterCount = filters.filter(({ name }) => !!query[name]).length;
    const hasFilters = !!query.search || filterCount > 0;
    const total = currentData?.totalItems ?? 0;
    const first = total ? (query.page - 1) * query.pageSize + 1 : 0;
    const last = Math.min(query.page * query.pageSize, total);
    const formatCount = new Intl.NumberFormat(locale);
    const outOfRange = !!currentData && query.page > Math.max(1, currentData.totalPages);

    return (
        <div className={cn("space-y-4", stackedOrder && "@container/list")}>
            {toolbar ?? (
                <ListToolbar
                    label={label}
                    searchPlaceholder={searchPlaceholder}
                    columns={columns}
                    filters={filters}
                    state={state}
                    compact={
                        !!stackedOrder &&
                        (filters.length > 0 || columns.some((column) => column.sortBy))
                    }
                    filterCount={filterCount}
                />
            )}
            <div className="overflow-hidden rounded-xl border border-border bg-card">
                <div className="overflow-x-auto">
                    <table
                        aria-label={label}
                        aria-busy={isFetching}
                        className={cn(
                            "w-full border-collapse text-left text-sm",
                            stackedOrder && "@max-3xl/list:block",
                        )}
                    >
                        <thead
                            className={cn(
                                "bg-muted/40 text-xs font-semibold text-muted-foreground",
                                stackedOrder && "@max-3xl/list:hidden",
                            )}
                        >
                            <tr>
                                {columns.map(({ id, sortBy, label }) => {
                                    const active = !!sortBy && query.sortBy === sortBy;
                                    const SortIcon =
                                        query.sortDirection === "asc" ? ArrowUp : ArrowDown;
                                    return (
                                        <th
                                            key={id}
                                            scope="col"
                                            className={cn(
                                                "whitespace-nowrap px-4 py-3",
                                                stackedOrder &&
                                                    "last:text-right @max-4xl/list:px-2.5",
                                            )}
                                            aria-sort={
                                                active
                                                    ? query.sortDirection === "asc"
                                                        ? "ascending"
                                                        : "descending"
                                                    : undefined
                                            }
                                        >
                                            {sortBy ? (
                                                <button
                                                    type="button"
                                                    className="inline-flex cursor-pointer items-center gap-1.5 hover:text-foreground focus-visible:outline-ring"
                                                    onClick={() =>
                                                        change({
                                                            sortBy,
                                                            sortDirection:
                                                                active &&
                                                                query.sortDirection === "asc"
                                                                    ? "desc"
                                                                    : "asc",
                                                        })
                                                    }
                                                >
                                                    {label}
                                                    {active && (
                                                        <SortIcon size={12} aria-hidden="true" />
                                                    )}
                                                </button>
                                            ) : (
                                                label
                                            )}
                                        </th>
                                    );
                                })}
                            </tr>
                        </thead>
                        <tbody className={stackedOrder ? "@max-3xl/list:block" : undefined}>
                            {!error &&
                                currentData?.items.map((row) => (
                                    <tr
                                        key={row.id}
                                        className={cn(
                                            "border-t border-border hover:bg-muted/30",
                                            stackedOrder &&
                                                "@max-3xl/list:grid @max-3xl/list:grid-cols-[minmax(0,1fr)_auto] @max-3xl/list:items-center @max-3xl/list:gap-x-2 @max-3xl/list:gap-y-1 @max-3xl/list:p-4 @max-3xl/list:first:border-0",
                                        )}
                                    >
                                        {columns.map(({ id, render, label }) => {
                                            const order = stackedOrder?.indexOf(id);
                                            return (
                                                <td
                                                    key={id}
                                                    style={stackedOrder ? { order } : undefined}
                                                    className={cn(
                                                        "px-4 py-3",
                                                        order !== undefined && [
                                                            "@max-3xl/list:wrap-anywhere @max-3xl/list:p-0 @3xl/list:last:text-right @3xl/list:@max-4xl/list:px-2.5",
                                                            id === "actions" &&
                                                                stackedOrder?.at(-1) === id &&
                                                                order % 2 === 0 &&
                                                                "@max-3xl/list:col-span-2 @max-3xl/list:mt-2",
                                                            order % 2 === 1 &&
                                                                "@max-3xl/list:text-right",
                                                            order > 1 &&
                                                                "@max-3xl/list:text-xs @max-3xl/list:text-muted-foreground",
                                                        ],
                                                    )}
                                                >
                                                    {stackedOrder && (
                                                        <span className="sr-only @3xl/list:hidden">
                                                            {label}{" "}
                                                        </span>
                                                    )}
                                                    {render(row)}
                                                </td>
                                            );
                                        })}
                                    </tr>
                                ))}
                            {(error != null || !currentData?.items.length) && (
                                <tr
                                    className={cn(
                                        "border-t border-border",
                                        stackedOrder &&
                                            "@max-3xl/list:block @max-3xl/list:border-t-0",
                                    )}
                                >
                                    <td
                                        colSpan={columns.length}
                                        className={cn(
                                            "px-4 py-12 text-center text-muted-foreground",
                                            stackedOrder && "@max-3xl/list:block",
                                        )}
                                    >
                                        {error != null ? (
                                            <div className="space-y-3">
                                                <p role="alert">{getApiError(error, t).message}</p>
                                                <Button
                                                    size="small"
                                                    variant="secondary"
                                                    onClick={() => void refetch()}
                                                >
                                                    {t("accounts.retry")}
                                                </Button>
                                            </div>
                                        ) : (
                                            <p role="status">
                                                {isFetching
                                                    ? t("route.loading")
                                                    : outOfRange
                                                      ? t("list.pageUnavailable")
                                                      : hasFilters
                                                        ? t("list.noMatches")
                                                        : empty}
                                            </p>
                                        )}
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
                {currentData && !error && (!stackedOrder || total > 0 || outOfRange) && (
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 text-xs text-muted-foreground">
                        <p aria-live="polite">
                            {currentData.items.length
                                ? t("list.range", {
                                      first: formatCount.format(first),
                                      last: formatCount.format(last),
                                      total: formatCount.format(total),
                                  })
                                : t("list.total", { total: formatCount.format(total) })}
                        </p>
                        <div
                            className={cn(
                                "flex flex-wrap items-center gap-2",
                                stackedOrder && "@max-sm/list:[&_button]:px-2.5",
                            )}
                        >
                            <label className="flex items-center gap-2 whitespace-nowrap">
                                <span className={stackedOrder ? "@max-xs/list:sr-only" : undefined}>
                                    {t("list.pageSize")}
                                </span>
                                <select
                                    value={query.pageSize}
                                    onChange={(event) => change({ pageSize: event.target.value })}
                                    className={listFieldClass + " w-auto"}
                                >
                                    {pageSizes.map((size) => (
                                        <option key={size} value={size}>
                                            {size}
                                        </option>
                                    ))}
                                </select>
                            </label>
                            <Button
                                size="small"
                                variant="secondary"
                                aria-label={t("accounts.previous")}
                                disabled={query.page <= 1 || isFetching || hasPendingText}
                                onClick={() =>
                                    change({
                                        page: Math.min(
                                            query.page - 1,
                                            Math.max(currentData.totalPages, 1),
                                        ),
                                    })
                                }
                            >
                                <ChevronLeft size={15} aria-hidden="true" />
                            </Button>
                            <Button
                                size="small"
                                variant="secondary"
                                aria-label={t("accounts.next")}
                                disabled={
                                    query.page >= currentData.totalPages ||
                                    isFetching ||
                                    hasPendingText
                                }
                                onClick={() => change({ page: query.page + 1 })}
                            >
                                <ChevronRight size={15} aria-hidden="true" />
                            </Button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
