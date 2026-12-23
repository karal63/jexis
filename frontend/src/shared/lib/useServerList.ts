import { useEffect, useEffectEvent, useState, type ReactNode } from "react";
import { useLocation, useSearchParams } from "react-router-dom";

export const pageSizes = [20, 50, 100];
const textFilterDelay = 300;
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
    type?: "date";
    name: string;
    label: string;
    options?: readonly { value: string; label: string }[];
}

export interface ListOptions<Row> {
    columns: ListColumn<Row>[];
    filters?: ListFilter[];
    defaultSort: Pick<ListQuery, "sortBy" | "sortDirection">;
}

export function useServerList<Row>({
    columns,
    filters = [],
    defaultSort,
    paramPrefix = "",
    privateState,
}: ListOptions<Row> & {
    paramPrefix?: string;
    privateState?: [URLSearchParams, (params: URLSearchParams) => void];
}) {
    const [routeParams, setParams] = useSearchParams();
    const params = privateState?.[0] ?? routeParams;
    const location = useLocation();
    const readParam = (name: string) => params.get(paramPrefix + name);
    const [draft, setDraft] = useState<{ locationKey: string; values: Record<string, string> }>();
    const textEdits = draft?.locationKey === location.key ? draft.values : undefined;
    if (draft && !textEdits) setDraft(undefined);
    const pendingText = Object.fromEntries(
        Object.entries(textEdits ?? {}).filter(
            ([name, value]) => value.trim() !== (readParam(name) ?? "").trim(),
        ),
    );
    const hasPendingText = Object.keys(pendingText).length > 0;
    const page = Number(readParam("page"));
    const pageSize = Number(readParam("pageSize"));
    const sortBy = readParam("sortBy");
    const sortDirection = readParam("sortDirection");
    const query: ListQuery = {
        page: Number.isSafeInteger(page) && page > 0 && page <= 2147483647 ? page : 1,
        pageSize: pageSizes.includes(pageSize) ? pageSize : pageSizes[0],
        search: readParam("search")?.trim() || undefined,
        sortBy:
            sortBy && columns.some((col) => col.sortBy === sortBy) ? sortBy : defaultSort.sortBy,
        sortDirection:
            sortDirection === "asc" || sortDirection === "desc"
                ? sortDirection
                : defaultSort.sortDirection,
    };
    for (const { name, options } of filters) {
        const value = readParam(name)?.trim();
        if (value && (!options || options.some((option) => option.value === value))) {
            query[name] = value;
        }
    }

    function textValue(name: string) {
        return textEdits?.[name] ?? readParam(name) ?? "";
    }

    function changeText(name: string, value: string) {
        setDraft({ locationKey: location.key, values: { ...textEdits, [name]: value } });
    }

    function change(values: Record<string, string | number | undefined>, replace = false) {
        const next = new URLSearchParams(params);
        next.delete(paramPrefix + "page");
        for (const [key, value] of Object.entries({ ...pendingText, ...values })) {
            if (value !== undefined && String(value).trim())
                next.set(paramPrefix + key, String(value));
            else next.delete(paramPrefix + key);
        }
        if (next.toString() === params.toString()) {
            setDraft(undefined);
            return;
        }
        if (privateState) {
            setDraft(undefined);
            privateState[1](next);
        } else setParams(next, { replace, state: location.state });
    }

    const applyText = useEffectEvent(() => {
        if (hasPendingText) change({}, true);
    });
    useEffect(() => {
        if (!hasPendingText) return;
        const timer = window.setTimeout(() => applyText(), textFilterDelay);
        return () => window.clearTimeout(timer);
    }, [textEdits, hasPendingText]);

    return { query, change, textValue, changeText, hasPendingText };
}
