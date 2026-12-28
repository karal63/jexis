import { useState } from "react";
import { Outlet, useOutletContext, useParams } from "react-router-dom";
import { type ListOptions, useServerList } from "@/shared/lib/useServerList";
import { ServerList } from "@/shared/ui/server-list";
import { useAdminRead } from "./access";

// Keep filters while moving between a list and a record, and discard them on access loss.
export function AdminTableState() {
    const state = useState(() => new URLSearchParams());
    return <Outlet context={state} />;
}

interface AdminPage<Row> {
    items: Row[];
    page: number;
    pageSize: number;
    total: number;
    pages: number;
}

export function AdminTable<Row extends { id: string }>(
    props: ListOptions<Row> & {
        endpoint: string;
        label: string;
        empty: string;
        searchPlaceholder?: string;
        scope?: Record<string, string>;
        local?: boolean;
        pollMs?: number;
        stackedOrder: string[];
    },
) {
    const { endpoint, local, scope, pollMs, ...options } = props;
    const tableState = useState(() => new URLSearchParams());
    const privateState = useOutletContext<[URLSearchParams, (params: URLSearchParams) => void]>();
    const state = useServerList({ ...options, privateState: local ? tableState : privateState });
    const { search, ...query } = state.query;
    const params = new URLSearchParams(scope);
    const { recordId } = useParams();
    if (recordId) params.set("recordId", recordId);
    for (const [key, value] of Object.entries(query)) {
        if (value !== undefined) params.set(key, String(value));
    }
    const result = useAdminRead<AdminPage<Row>>(endpoint + "?" + params, search, pollMs);
    const page = result.currentData;
    const currentData = page && { ...page, totalItems: page.total, totalPages: page.pages };
    return (
        <ServerList
            {...options}
            toolbar={!recordId && options.searchPlaceholder ? undefined : false}
            state={state}
            result={{ ...result, currentData }}
        />
    );
}
