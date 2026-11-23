import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Search } from "lucide-react";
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
    state: ReturnType<typeof useServerList<Row>>;
    result: {
        currentData?: ListPage<Row>;
        isFetching: boolean;
        error?: unknown;
        refetch: () => unknown;
    };
}

export function ServerList<Row extends { id: string }>({
    label,
    empty,
    searchPlaceholder,
    columns,
    filters = [],
    state: { query, change },
    result: { currentData, isFetching, error, refetch },
}: Omit<ServerListProps<Row>, "defaultSort">) {
    const { t, locale } = useI18n();
    const formKey = JSON.stringify([query.search, ...filters.map(({ name }) => query[name])]);
    const hasFilters = !!query.search || filters.some(({ name }) => !!query[name]);
    const total = currentData?.totalItems ?? 0;
    const first = total ? (query.page - 1) * query.pageSize + 1 : 0;
    const last = Math.min(query.page * query.pageSize, total);
    const formatCount = new Intl.NumberFormat(locale);
    const outOfRange = !!currentData && query.page > Math.max(1, currentData.totalPages);

    return (
        <div className="space-y-4">
            <form
                key={formKey}
                role="search"
                aria-label={label}
                className="flex flex-wrap items-end gap-2.5"
                onSubmit={(event) => {
                    event.preventDefault();
                    const data = new FormData(event.currentTarget);
                    change(
                        Object.fromEntries(
                            [...data].map(([key, value]) => [key, String(value).trim()]),
                        ),
                    );
                }}
            >
                <label className="min-w-48 flex-1">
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
                            defaultValue={query.search}
                            placeholder={searchPlaceholder ?? t("list.search")}
                            className={listFieldClass + " pl-9"}
                        />
                    </span>
                </label>
                {filters.map(({ name, label: filterLabel, options }) => (
                    <label key={name} className="grid max-w-48 gap-1 text-xs font-medium">
                        <span>{filterLabel}</span>
                        {options ? (
                            <select
                                name={name}
                                defaultValue={query[name] ?? ""}
                                className={listFieldClass}
                            >
                                <option value="">{t("list.all")}</option>
                                {options.map(({ value, label }) => (
                                    <option key={value} value={value}>
                                        {label}
                                    </option>
                                ))}
                            </select>
                        ) : (
                            <input
                                name={name}
                                defaultValue={query[name] ?? ""}
                                className={listFieldClass}
                            />
                        )}
                    </label>
                ))}
                <Button type="submit" size="small" variant="secondary">
                    {t("list.apply")}
                </Button>
                {hasFilters && (
                    <Button
                        size="small"
                        variant="secondary"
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
            </form>
            <div className="overflow-hidden rounded-xl border border-border bg-card">
                <div className="overflow-x-auto">
                    <table
                        aria-label={label}
                        aria-busy={isFetching}
                        className="w-full border-collapse text-left text-sm"
                    >
                        <thead className="bg-muted/40 text-xs font-semibold text-muted-foreground">
                            <tr>
                                {columns.map(({ id, sortBy, label }) => {
                                    const active = !!sortBy && query.sortBy === sortBy;
                                    const SortIcon =
                                        query.sortDirection === "asc" ? ArrowUp : ArrowDown;
                                    return (
                                        <th
                                            key={id}
                                            scope="col"
                                            className="whitespace-nowrap px-4 py-3"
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
                        <tbody>
                            {!error &&
                                currentData?.items.map((row) => (
                                    <tr
                                        key={row.id}
                                        className="border-t border-border hover:bg-muted/30"
                                    >
                                        {columns.map(({ id, render }) => (
                                            <td key={id} className="px-4 py-3">
                                                {render(row)}
                                            </td>
                                        ))}
                                    </tr>
                                ))}
                            {(error != null || !currentData?.items.length) && (
                                <tr className="border-t border-border">
                                    <td
                                        colSpan={columns.length}
                                        className="px-4 py-12 text-center text-muted-foreground"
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
                {currentData && !error && (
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
                        <div className="flex flex-wrap items-center gap-2">
                            <label className="flex items-center gap-2 whitespace-nowrap">
                                {t("list.pageSize")}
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
                                disabled={query.page <= 1 || isFetching}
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
                                disabled={query.page >= currentData.totalPages || isFetching}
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
