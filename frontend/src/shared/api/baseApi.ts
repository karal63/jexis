import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";
import type {
    BaseQueryApi,
    BaseQueryFn,
    FetchArgs,
    FetchBaseQueryError,
    FetchBaseQueryMeta,
} from "@reduxjs/toolkit/query";
import { stepUpHandlers, stepUpPrompt } from "./stepUp";
import { env } from "@/shared/config/env";
import { isBackgroundRequest, sessionEnded } from "./sessionEvents";

// A separate coordinator per store also keeps tests and future SSR requests isolated.
export function createBaseQuery(): BaseQueryFn<
    string | FetchArgs,
    unknown,
    FetchBaseQueryError,
    object,
    FetchBaseQueryMeta
> {
    const request = fetchBaseQuery({
        baseUrl: env.apiUrl,
        credentials: "include",
        timeout: 15000,
        prepareHeaders: (headers) => {
            const locale = typeof document === "undefined" ? "en" : document.documentElement.lang;
            headers.set("Accept-Language", locale === "pl" ? "pl" : "en");
            if (isBackgroundRequest()) headers.set("X-Jexis-Activity", "background");
            return headers;
        },
    });
    const coordinators = new WeakMap<
        object,
        { refresh?: ReturnType<typeof request>; generation: number }
    >();

    return async (args, api, options) => {
        let coordinator = coordinators.get(api.dispatch);
        if (!coordinator) {
            coordinator = { generation: 0 };
            coordinators.set(api.dispatch, coordinator);
        }
        const url = typeof args === "string" ? args : args.url;
        const publicRequest = [
            "/auth/login",
            "/auth/2fa/verify",
            "/auth/signup",
            "/auth/forgot-password",
            "/users/reset-password/confirm",
            "/auth/logout",
        ].includes(url);
        if (coordinator.refresh) await coordinator.refresh;
        const observedGeneration = coordinator.generation;
        // Revalidate only the affected account, including requests retried after session refresh.
        const requestResource = async () => {
            const result = await request(args, api, options);
            if (result.error?.status === 403) {
                const prompt = stepUpPrompt.safeParse(result.error.data);
                if (prompt.success) {
                    const handler = stepUpHandlers.get(api.getState);
                    const proof = await handler?.(prompt.data, api.signal);
                    if (!proof || api.signal.aborted)
                        return { error: { status: 403, data: { code: "MFA_CANCELLED" } } };
                    const original = typeof args === "string" ? { url: args } : args;
                    const headers = new Headers(original.headers as HeadersInit);
                    headers.set("X-Jexis-Proof", proof);
                    return request({ ...original, headers }, api, options);
                }
                const account = /^\/accounts\/([^/]+)(?:\/|$)/.exec(url);
                if (account && !url.endsWith("/permissions")) {
                    api.dispatch(
                        baseApi.util.invalidateTags([
                            { type: "AccountPermissions", id: account[1] },
                        ]),
                    );
                }
            }
            return result;
        };
        let result = await requestResource();
        if (result.error?.status !== 401 || publicRequest) return result;
        if (observedGeneration !== coordinator.generation) return requestResource();
        if (!coordinator.refresh) {
            // Tabs share rotating HttpOnly cookies. Concurrent refreshes could revoke each other.
            const rotate = () => request({ url: "/auth/refresh", method: "POST" }, api, options);
            coordinator.refresh =
                typeof navigator !== "undefined" && navigator.locks
                    ? navigator.locks.request("jexis-session-refresh", rotate)
                    : rotate();
        }
        const pending = coordinator.refresh;
        const refreshed = await pending;
        if (coordinator.refresh === pending) {
            coordinator.refresh = undefined;
            coordinator.generation++;
            if (refreshed.error?.status === 401 || refreshed.error?.status === 403) {
                api.dispatch(sessionEnded());
            }
        }
        if (refreshed.error) return { error: refreshed.error };
        result = await requestResource();
        if (result.error?.status === 401) api.dispatch(sessionEnded());
        return result;
    };
}

const baseQuery = createBaseQuery();

// Keep sensitive responses out of Redux while using the same session refresh as other requests.
export async function requestOutsideCache<T>(
    args: FetchArgs,
    store: Pick<BaseQueryApi, "dispatch" | "getState">,
    controller: AbortController,
): Promise<T> {
    const result = await baseQuery(
        args,
        {
            dispatch: store.dispatch,
            getState: store.getState,
            signal: controller.signal,
            abort: (reason) => controller.abort(reason),
            endpoint: args.url,
            type: "mutation",
            extra: undefined,
        },
        {},
    );
    if (result.error) throw result.error;
    return result.data as T;
}

export const baseApi = createApi({
    reducerPath: "api",
    baseQuery,
    tagTypes: [
        "Sessions",
        "Accounts",
        "Account",
        "AccountPermissions",
        "AccountMembers",
        "SentInvitations",
        "IncomingInvitations",
        "AccountAudit",
        "AccountNotifications",
        "AccountWallets",
        "AccountTransactions",
        "AccountCardholders",
        "AccountCards",
        "AccountSubscription",
        "AccountInvoices",
        "SubscriptionPaymentMethod",
        "PaymentMethods",
    ],
    endpoints: () => ({}),
});
