import type { Account } from "@/features/accounts";
import type { Card } from "@/features/cards/cardsApi";
import { baseApi } from "@/shared/api/baseApi";
import type { ListPage, ListQuery } from "@/shared/lib/useServerList";

export type MemberRole = "OWNER" | "ADMIN" | "MEMBER";
export type AssignableRole = Exclude<MemberRole, "OWNER">;
export interface Member {
    id: string;
    account: Account;
    user: {
        id: string;
        email: string;
        firstName: string;
        lastName: string;
        publicId: string | null;
    };
    role: MemberRole;
    displayName: string | null;
    effectiveDisplayName: string;
    twoFactorEnabled?: boolean;
}

export interface FinancialRecord {
    id: string;
    status: string;
    createdAt: string;
}

interface Payment<Amount extends number | string = number> extends FinancialRecord {
    amount: Amount;
    currency: string;
}

export interface Transaction extends Payment {
    merchantName: string | null;
    bankName: string | null;
    type: string;
    direction: string;
}
export interface Authorization extends Payment<number | string> {
    cardLast4?: string;
    canFreezeCard?: boolean;
    cardholderName?: string | null;
    declineReason?: string | null;
    approved: boolean | null;
    merchantName: string | null;
    merchantCategory: string | null;
    merchantCity: string | null;
    merchantCountry: string | null;
}
export interface Dispute extends Payment {
    reason: string | null;
    resolvedAt: string | null;
    transaction: { id: string; cardId: { walletDeleted?: boolean } | null } | null;
    wallet: { id: string; name: string } | null;
}

export type MemberKey = { accountId: string; memberId: string };
type AccountList = { accountId: string; params: ListQuery };
type ResourceList = MemberKey & { params: ListQuery };

const accountMembers = (accountId: string) => `/accounts/${accountId}/members`;
const memberPath = ({ accountId, memberId }: MemberKey) =>
    `${accountMembers(accountId)}/${memberId}`;
const tags = (accountId: string) => [{ type: "AccountMembers" as const, id: accountId }];
const changed = (accountId: string) => [
    ...tags(accountId),
    { type: "AccountAudit" as const, id: accountId },
];

const membersApi = baseApi.injectEndpoints({
    endpoints: (builder) => ({
        accountMembers: builder.query<ListPage<Member>, AccountList>({
            query: ({ accountId, params }) => ({ url: accountMembers(accountId), params }),
            providesTags: (_result, _error, { accountId }) => tags(accountId),
        }),
        accountMember: builder.query<Member, MemberKey>({
            query: memberPath,
            providesTags: (_result, _error, { accountId }) => tags(accountId),
        }),
        addMember: builder.mutation<
            Member,
            { accountId: string; publicId: string; role: AssignableRole }
        >({
            query: (body) => ({ url: "/members/add", method: "POST", body }),
            invalidatesTags: (_result, error, { accountId }) => (error ? [] : changed(accountId)),
        }),
        editMemberDisplayName: builder.mutation<Member, MemberKey & { displayName: string | null }>(
            {
                query: ({ displayName, ...member }) => ({
                    url: `${memberPath(member)}/display-name`,
                    method: "PUT",
                    body: { displayName },
                }),
                invalidatesTags: (_result, error, { accountId }) =>
                    error ? [] : changed(accountId),
            },
        ),
        editMemberRole: builder.mutation<Member, MemberKey & { role: AssignableRole }>({
            query: ({ role, ...member }) => ({
                url: `${memberPath(member)}/edit`,
                method: "PATCH",
                body: { role },
            }),
            invalidatesTags: (_result, error, { accountId }) => (error ? [] : changed(accountId)),
        }),
        removeMember: builder.mutation<void, MemberKey>({
            query: (member) => ({ url: `${memberPath(member)}/remove`, method: "POST" }),
            invalidatesTags: (_result, error, { accountId }) =>
                error ? [] : [...changed(accountId), { type: "AccountPermissions", id: accountId }],
        }),
        memberCards: builder.query<ListPage<Card>, ResourceList>({
            query: ({ params, ...member }) => ({ url: `${memberPath(member)}/cards`, params }),
        }),
        memberTransactions: builder.query<ListPage<Transaction>, ResourceList>({
            query: ({ params, ...member }) => ({
                url: `${memberPath(member)}/transactions`,
                params,
            }),
        }),
        memberAuthorizations: builder.query<ListPage<Authorization>, ResourceList>({
            query: ({ params, ...member }) => ({
                url: `${memberPath(member)}/authorizations`,
                params,
            }),
        }),
        memberDisputes: builder.query<ListPage<Dispute>, ResourceList>({
            query: ({ params, ...member }) => ({ url: `${memberPath(member)}/disputes`, params }),
        }),
    }),
});

export const {
    useAccountMembersQuery,
    useAccountMemberQuery,
    useAddMemberMutation,
    useEditMemberDisplayNameMutation,
    useEditMemberRoleMutation,
    useRemoveMemberMutation,
    useMemberCardsQuery,
    useMemberTransactionsQuery,
    useMemberAuthorizationsQuery,
    useMemberDisputesQuery,
} = membersApi;
