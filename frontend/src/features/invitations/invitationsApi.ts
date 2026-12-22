import { baseApi } from "@/shared/api/baseApi";
import type { ListPage } from "@/shared/lib/useServerList";
import type { AssignableRole } from "@/features/members/membersApi";
import { useAppSelector } from "@/app/hooks";

export interface Invitation {
    id: string;
    accountId: string;
    companyName: string;
    inviterName: string;
    email: string;
    role: AssignableRole;
    status: "PENDING" | "ACCEPTED" | "DECLINED" | "REVOKED" | "EXPIRED";
    createdAt: string;
    expiresAt: string;
    lastSentAt: string;
    sendCount: number;
    memberId: string | null;
}

type History = { accountId: string; page: number; pageSize: number; search?: string };
type NewInvitation = Pick<Invitation, "accountId" | "email" | "role">;
type Manage = Pick<Invitation, "accountId" | "id"> & { action: "resend" | "revoke" };
type Reply = { id: string; action: "accept" | "decline" };

const company = (id: string) => `/accounts/${id}/invitations`;
const personal = (id: string) => `/me/invitations/${encodeURIComponent(id)}`;
const updates = (id: string) => [
    { type: "SentInvitations" as const, id },
    { type: "AccountAudit" as const, id },
];
const invitationsApi = baseApi.injectEndpoints({
    endpoints: (builder) => ({
        invitationHistory: builder.query<ListPage<Invitation>, History>({
            query: ({ accountId, ...params }) => ({ url: company(accountId), params }),
            providesTags: (_, __, { accountId }) => [{ type: "SentInvitations", id: accountId }],
        }),
        inviteEmployee: builder.mutation<Invitation, NewInvitation>({
            query: ({ accountId, ...body }) => ({ url: company(accountId), method: "POST", body }),
            invalidatesTags: (result) => (result ? updates(result.accountId) : []),
        }),
        manageInvitation: builder.mutation<Invitation, Manage>({
            query: ({ accountId, id, action }) => ({
                url: `${company(accountId)}/${id}/${action}`,
                method: "POST",
            }),
            invalidatesTags: (_, __, { accountId }) => updates(accountId),
        }),
        incomingInvitations: builder.query<Invitation[], void>({
            query: () => "/me/invitations",
            providesTags: ["IncomingInvitations"],
        }),
        reviewInvitation: builder.query<Invitation, string>({
            query: personal,
            providesTags: ["IncomingInvitations"],
        }),
        answerInvitation: builder.mutation<Invitation, Reply>({
            query: ({ id, action }) => ({ url: `${personal(id)}/${action}`, method: "POST" }),
            invalidatesTags: (result) =>
                result?.status === "ACCEPTED"
                    ? [
                          "IncomingInvitations",
                          "Accounts",
                          { type: "AccountPermissions", id: result.accountId },
                      ]
                    : ["IncomingInvitations"],
        }),
    }),
});

export const {
    useInvitationHistoryQuery,
    useInviteEmployeeMutation,
    useManageInvitationMutation,
    useReviewInvitationQuery,
    useAnswerInvitationMutation,
} = invitationsApi;

export function useIncomingInvitations() {
    const active = useAppSelector((state) => state.session.user?.isActivated);
    return invitationsApi.useIncomingInvitationsQuery(undefined, {
        skip: !active,
        pollingInterval: 30000,
        skipPollingIfUnfocused: true,
        refetchOnFocus: true,
        refetchOnMountOrArgChange: true,
    });
}
