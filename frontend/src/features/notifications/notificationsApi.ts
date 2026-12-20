import { baseApi } from "@/shared/api/baseApi";
import { boundary, type AuditEvent } from "@/features/audit/auditApi";
import type { ListPage, ListQuery } from "@/shared/lib/useServerList";

export interface InboxItem {
    id: string;
    readAt: string | null;
    event: AuditEvent;
}

// Separate cache entries across permission changes. The API resolves access independently.
export interface InboxScope {
    accountId: string;
    audience: "OWNER" | "ADMIN" | "MEMBER";
}

const path = (accountId: string) => `/accounts/${accountId}/notifications`;
const tags = (id: string) => [{ type: "AccountNotifications" as const, id }];
export const inboxPolling = {
    pollingInterval: 30_000,
    skipPollingIfUnfocused: true,
    refetchOnFocus: true,
    refetchOnMountOrArgChange: true,
};

const notificationsApi = baseApi.injectEndpoints({
    endpoints: (builder) => ({
        notificationCount: builder.query<{ count: number }, InboxScope>({
            query: ({ accountId }) => ({
                url: path(accountId) + "/unread-count",
                headers: { "X-Jexis-Activity": "background" },
            }),
            providesTags: (_result, _error, { accountId }) => tags(accountId),
            keepUnusedDataFor: 0,
        }),
        notifications: builder.query<
            ListPage<InboxItem>,
            InboxScope & { params: Partial<ListQuery> }
        >({
            query: ({ accountId, params }) => ({
                url: path(accountId),
                params: { ...params, from: boundary(params.from), to: boundary(params.to, true) },
            }),
            providesTags: (_result, _error, { accountId }) => tags(accountId),
            keepUnusedDataFor: 0,
        }),
        markNotificationRead: builder.mutation<void, { accountId: string; id: string }>({
            query: ({ accountId, id }) => ({
                url: path(accountId) + "/" + id + "/read",
                method: "PATCH",
            }),
            invalidatesTags: (_result, _error, { accountId }) => tags(accountId),
        }),
        markAllNotificationsRead: builder.mutation<void, string>({
            query: (accountId) => ({ url: path(accountId) + "/read-all", method: "PATCH" }),
            invalidatesTags: (_result, _error, accountId) => tags(accountId),
        }),
    }),
});

export const {
    useNotificationCountQuery,
    useNotificationsQuery,
    useMarkNotificationReadMutation,
    useMarkAllNotificationsReadMutation,
} = notificationsApi;
