import type { ReactNode } from "react";
import { useSearchParams } from "react-router-dom";

export const pageSizes = [20, 50, 100];
export interface ListPage<Row> {
    items: Row[];
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
}

export interface ListQuery extends Record<string, string | number | undefined> {
    page: number;
    pageSize: number;
    search?: string;
    sortBy: string;
    sortDirection: "asc" | "desc";
}

export interface ListColumn<Row> {
    id: string;
    label: string;
    sortBy?: string;
    render: (row: Row) => ReactNode;
}

interface ListFilter {
    name: string;
    label: string;
    options?: readonly { value: string; label: string }[];
}

export interface ListOptions<Row> {
    columns: ListColumn<Row>[];
    filters?: ListFilter[];
    defaultSort: Pick<ListQuery, "sortBy" | "sortDirection">;
}

export function useServerList<Row>({ columns, filters = [], defaultSort }: ListOptions<Row>) {
    const [params, setParams] = useSearchParams();
    const page = Number(params.get("page"));
    const pageSize = Number(params.get("pageSize"));
    const sortBy = params.get("sortBy");
    const sortDirection = params.get("sortDirection");
    const query: ListQuery = {
        page: Number.isSafeInteger(page) && page > 0 && page <= 2147483647 ? page : 1,
        pageSize: pageSizes.includes(pageSize) ? pageSize : pageSizes[0],
        search: params.get("search")?.trim() || undefined,
        sortBy:
            sortBy && columns.some((col) => col.sortBy === sortBy) ? sortBy : defaultSort.sortBy,
        sortDirection:
            sortDirection === "asc" || sortDirection === "desc"
                ? sortDirection
                : defaultSort.sortDirection,
    };
    for (const { name, options } of filters) {
        const value = params.get(name)?.trim();
        if (value && (!options || options.some((option) => option.value === value))) {
            query[name] = value;
        }
    }

    function change(values: Record<string, string | number | undefined>) {
        const next = new URLSearchParams(params);
        next.delete("page");
        for (const [key, value] of Object.entries(values)) {
            if (value !== undefined && value !== "") next.set(key, String(value));
            else next.delete(key);
        }
        setParams(next);
    }

    return { query, change };
}
