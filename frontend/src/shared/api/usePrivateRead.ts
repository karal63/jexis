import { useEffect, useState } from "react";
import { useStore } from "react-redux";
import { requestOutsideCache } from "./baseApi";
import { getApiError } from "./apiError";

// Sensitive arguments and rows live only inside the mounted, session-scoped page.
// Use the app's RTK base query for refresh and step-up without retaining records in Redux.
export function usePrivateRead<T>(
    url: string,
    search?: string,
    pollMs?: number,
    deny?: (error: unknown) => void,
) {
    const store = useStore();
    const [attempt, retry] = useState(0);
    const [poll, refresh] = useState(0);
    const key = JSON.stringify([url, search, attempt]);
    const [result, setResult] = useState<{ key: string; data?: T; error?: unknown }>();
    useEffect(() => {
        const controller = new AbortController();
        const headers = search ? { "X-Jexis-Search": encodeURIComponent(search) } : undefined;
        void requestOutsideCache<T>({ url, headers, cache: "no-store" }, store, controller).then(
            (data) => {
                if (!controller.signal.aborted) setResult({ key, data });
            },
            (error) => {
                if (controller.signal.aborted) return;
                const { status, code } = getApiError(error);
                if (deny && status === 403 && code !== "MFA_CANCELLED") deny(error);
                else setResult({ key, error });
            },
        );
        return () => controller.abort();
    }, [store, url, search, key, deny, poll]);
    // Wait for settlement before scheduling the next read. Keep the current
    // snapshot visible during automatic refreshes of the same URL.
    useEffect(() => {
        if (!pollMs || result?.key !== key) return;
        const timer = window.setTimeout(() => refresh((n) => n + 1), pollMs);
        return () => window.clearTimeout(timer);
    }, [result, pollMs, key]);
    const current = result?.key === key ? result : undefined;
    return {
        currentData: current?.data,
        error: current?.error,
        isFetching: !current,
        refetch: () => retry((n) => n + 1),
    };
}
