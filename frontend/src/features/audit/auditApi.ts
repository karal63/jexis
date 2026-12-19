import { baseApi } from "@/shared/api/baseApi";
import type { ListPage, ListQuery } from "@/shared/lib/useServerList";
import type { MemberRole } from "@/features/members/membersApi";

export const auditActions = [
    "MEMBER_ADDED",
    "MEMBER_REMOVED",
    "MEMBER_ROLE_CHANGED",
    "MEMBER_DISPLAY_NAME_CHANGED",
] as const;

type Change<T> = { before: T | null; after: T | null };

export interface AuditEntry {
    id: string;
    createdAt: string;
    actorId: string;
    actorName: string;
    actorType: "USER";
    action: (typeof auditActions)[number];
    resourceId: string;
    resourceName: string;
    resourceType: "MEMBER";
    changes: { role: Change<MemberRole> } | { displayName: Change<string> };
}

// The picker includes both calendar days. Advance by a local day even across DST.
function boundary(value: ListQuery[string], nextDay = false) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
    const date = new Date(value + "T00:00:00");
    if (Number.isNaN(date.getTime())) return undefined;
    if (nextDay) date.setDate(date.getDate() + 1);
    return date.toISOString();
}

const auditApi = baseApi.injectEndpoints({
    endpoints: (builder) => ({
        accountAudit: builder.query<ListPage<AuditEntry>, { accountId: string; params: ListQuery }>(
            {
                query: ({ accountId, params }) => ({
                    url: `/accounts/${accountId}/audit-logs`,
                    params: {
                        ...params,
                        from: boundary(params.from),
                        to: boundary(params.to, true),
                    },
                }),
                keepUnusedDataFor: 0,
                providesTags: (_result, _error, { accountId }) => [
                    { type: "AccountAudit", id: accountId },
                ],
            },
        ),
    }),
});

export const { useAccountAuditQuery } = auditApi;
