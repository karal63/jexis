import { baseApi } from "@/shared/api/baseApi";
import type { ListPage, ListQuery } from "@/shared/lib/useServerList";

export const auditResources = [
    "ACCOUNT",
    "SUBSCRIPTION",
    "DISPUTE",
    "INVITATION",
    "MEMBER",
    "WALLET",
    "CARDHOLDER",
    "CARD",
    "BANK_ACCOUNT",
    "TRANSFER",
] as const;
export const auditActions = [
    "ACCOUNT_CREATED",
    "ACCOUNT_UPDATED",
    "ACCOUNT_DELETED",
    "SUBSCRIPTION_REQUESTED",
    "SUBSCRIPTION_CHANGED",
    "DISPUTE_DRAFT_REQUESTED",
    "DISPUTE_SUBMISSION_REQUESTED",
    "DISPUTE_UPDATED",
    "MEMBER_INVITATION_CREATED",
    "MEMBER_INVITATION_RESENT",
    "MEMBER_INVITATION_REVOKED",
    "MEMBER_INVITATION_ACCEPTED",
    "MEMBER_INVITATION_DECLINED",
    "MEMBER_INVITATION_EXPIRED",
    "MEMBER_INVITATION_BLOCKED",
    "MEMBER_ADDED",
    "MEMBER_REMOVED",
    "MEMBER_ROLE_CHANGED",
    "MEMBER_DISPLAY_NAME_CHANGED",
    "WALLET_CREATED",
    "WALLET_RENAMED",
    "WALLET_CLOSED",
    "CARDHOLDER_INVITED",
    "CARDHOLDER_CREATED",
    "CARDHOLDER_UPDATED",
    "CARDHOLDER_REMOVED",
    "CARD_ISSUED",
    "CARD_FROZEN",
    "CARD_UNFROZEN",
    "CARD_CANCELED",
    "CARD_REMOVED",
    "CARD_LIMITS_CHANGED",
    "CARD_REPLACEMENT_STARTED",
    "CARD_REPLACED",
    "BANK_ACCOUNT_LINKED",
    "BANK_ACCOUNT_REMOVED",
    "TRANSFER_REQUESTED",
    "TRANSFER_REJECTED",
    "TRANSFER_CANCEL_REQUESTED",
    "TRANSFER_PROCESSING",
    "TRANSFER_COMPLETED",
    "TRANSFER_FAILED",
    "TRANSFER_CANCELED",
    "TRANSFER_RETURNED",
    "TRANSFER_ARRIVAL_CHANGED",
] as const;

export interface AuditEntry extends AuditEvent {
    id: string;
    resourceId: string;
}

export interface AuditEvent {
    id: string | null;
    createdAt: string;
    actorId: string | null;
    actorName: string;
    actorType: "USER" | "STRIPE" | "SYSTEM";
    action: (typeof auditActions)[number];
    resourceId: string | null;
    resourceName: string;
    resourceType: (typeof auditResources)[number];
    changes: Record<string, { before: string | null; after: string | null }>;
    metadata?: {
        role?: "MEMBER" | "ADMIN";
        amount?: string;
        currency?: string;
        direction?: "DEBIT" | "CREDIT";
        wallet?: string;
        reason?: "lost" | "damaged" | "expired" | "stolen";
        replacementId?: string;
        bankAccountId?: string;
        requestId?: string;
    };
}

// The picker includes both calendar days. Advance by a local day even across DST.
export function boundary(value: ListQuery[string], nextDay = false) {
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
