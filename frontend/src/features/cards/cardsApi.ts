import type { Authorization, Dispute, Transaction } from "@/features/members/membersApi";
import { baseApi } from "@/shared/api/baseApi";
import type { ListPage, ListQuery } from "@/shared/lib/useServerList";

export const recentCardsQuery = {
    page: 1,
    pageSize: 3,
    sortBy: "createdAt",
    sortDirection: "desc",
} as const;

export const cardStatuses = ["active", "inactive", "canceled"] as const;
export const replacementReasons = ["damaged", "expired", "lost", "stolen"] as const;
export const spendingIntervals = [
    "per_authorization",
    "daily",
    "weekly",
    "monthly",
    "yearly",
    "all_time",
] as const;

export type CardStatus = (typeof cardStatuses)[number];
export type ReplacementReason = (typeof replacementReasons)[number];
export type SpendingInterval = (typeof spendingIntervals)[number];
export type SpendingLimit = { amount: number; interval: SpendingInterval };
export type SpendingLimitUsage = SpendingLimit & {
    postedAmount: number | null;
    pendingAmount: number | null;
    resetsAt: string | null;
};

type AccountList = { accountId: string; params: ListQuery };
export type CardKey = { accountId: string; cardId: string };
export interface CardAuthorization extends Authorization {
    cardId: { id: string; last4: string; user: { id: string } };
    walletId: { id: string; name: string; account: { id: string } };
    walletDeleted: boolean;
    cardDeleted: boolean;
    transactionIds: string[];
}
export type CardOption = { id: string; name: string };
export interface Card {
    id: string;
    last4: string;
    status: CardStatus;
    brand: string;
    type: string;
    currency: string;
    expYear: number;
    createdAt: string;
    cardHolder: CardOption & { account: { connectAccountId: string }; user?: Card["user"] };
    treasuryAccount: CardOption;
    user: { id: string; firstName: string; lastName: string; email: string };
    spendingLimits: SpendingLimit[] | null;
    pendingReplacementReason: ReplacementReason | null;
    replacementCardId: string | null;
    cardholderDeleted?: boolean;
    walletDeleted?: boolean;
}

type CreateCard = { accountId: string; cardHolderId: string; walletId: string };
export type EditCard = { status?: CardStatus; spendingLimits?: SpendingLimit[] };

const accountCards = (accountId: string) => `/accounts/${accountId}/cards`;
export const cardPath = (cardId: string) => `/cards/${cardId}`;
const tags = (id: string) => [{ type: "AccountCards" as const, id }];
const cardWithRelationsTags = (id: string) => [
    ...tags(id),
    { type: "AccountCardholders" as const, id },
    { type: "AccountWallets" as const, id },
];

const cardsApi = baseApi.injectEndpoints({
    endpoints: (builder) => ({
        accountCards: builder.query<ListPage<Card>, AccountList>({
            query: ({ accountId, params }) => ({ url: accountCards(accountId), params }),
            providesTags: (_result, _error, { accountId }) => cardWithRelationsTags(accountId),
        }),
        myCards: builder.query<ListPage<Card>, AccountList>({
            query: ({ accountId, params }) => ({ url: `/accounts/${accountId}/my-cards`, params }),
            providesTags: (_result, _error, { accountId }) => cardWithRelationsTags(accountId),
        }),
        memberOverviewCards: builder.query<Card[], string>({
            async queryFn(accountId, api, _options, request) {
                const cards = new Map<string, Card>();
                let page = 1;
                let totalPages = 1;
                do {
                    const result = await request({
                        url: `/accounts/${accountId}/my-cards`,
                        params: { page, pageSize: 100, sortBy: "createdAt", sortDirection: "desc" },
                    });
                    if (result.error) return { error: result.error };
                    const data = result.data as ListPage<Card>;
                    for (const card of data.items) cards.set(card.id, card);
                    totalPages = data.totalPages;
                    page++;
                } while (page <= totalPages && !api.signal.aborted);
                return { data: Array.from(cards.values()) };
            },
            providesTags: (_result, _error, accountId) => cardWithRelationsTags(accountId),
        }),
        accountCard: builder.query<Card, CardKey>({
            query: ({ accountId, cardId }) => `${accountCards(accountId)}/${cardId}`,
            providesTags: (_result, _error, { accountId }) => cardWithRelationsTags(accountId),
        }),
        cardSpendingLimitUsage: builder.query<
            SpendingLimitUsage[],
            CardKey & { personal?: boolean }
        >({
            query: ({ accountId, cardId, personal }) =>
                `/accounts/${accountId}/${personal ? "my-cards" : "cards"}/${cardId}/spending-limit-usage`,
            providesTags: (_result, _error, { accountId }) => tags(accountId),
        }),
        cardTransactions: builder.query<ListPage<Transaction>, CardKey & { params: ListQuery }>({
            query: ({ cardId, params }) => ({ url: `${cardPath(cardId)}/transactions`, params }),
            providesTags: (_result, _error, { accountId }) => tags(accountId),
        }),
        cardAuthorizations: builder.query<ListPage<Authorization>, CardKey & { params: ListQuery }>(
            {
                query: ({ accountId, cardId, params }) => ({
                    url: `${accountCards(accountId)}/${cardId}/authorizations`,
                    params,
                }),
                providesTags: (_result, _error, { accountId }) => tags(accountId),
            },
        ),
        cardAuthorization: builder.query<CardAuthorization, string>({
            query: (authorizationId) => `/authorizations/${encodeURIComponent(authorizationId)}`,
            providesTags: (row) => (row ? cardWithRelationsTags(row.walletId.account.id) : []),
        }),
        cardDisputes: builder.query<ListPage<Dispute>, CardKey & { params: ListQuery }>({
            query: ({ cardId, params }) => ({ url: `${cardPath(cardId)}/disputes`, params }),
        }),
        createCard: builder.mutation<Card, CreateCard>({
            query: (body) => ({ url: "/cards/create", method: "POST", body }),
            invalidatesTags: (_result, error, { accountId }) => (error ? [] : tags(accountId)),
        }),
        editCard: builder.mutation<Card, CardKey & EditCard>({
            query: ({ cardId, accountId: _accountId, ...body }) => ({
                url: `${cardPath(cardId)}/edit`,
                method: "PATCH",
                body,
            }),
            invalidatesTags: (_result, error, { accountId }) => (error ? [] : tags(accountId)),
        }),
        replaceCard: builder.mutation<Card, CardKey & { replacementReason: ReplacementReason }>({
            query: ({ cardId, replacementReason }) => ({
                url: `${cardPath(cardId)}/replace`,
                method: "POST",
                body: { replacementReason },
            }),
            // A failed issuance can leave the old card canceled with a pending replacement.
            invalidatesTags: (_result, _error, { accountId }) => tags(accountId),
        }),
        deleteCard: builder.mutation<void, CardKey>({
            query: ({ cardId }) => ({ url: `${cardPath(cardId)}/delete`, method: "POST" }),
            invalidatesTags: (_result, error, { accountId }) => (error ? [] : tags(accountId)),
        }),
        simulateCardPayment: builder.mutation<
            string,
            CardKey & { amount: number; currency: string }
        >({
            query: ({ cardId, amount, currency }) => ({
                url: "/test/cards/card-payment",
                method: "POST",
                body: { cardId, amount, currency },
                responseHandler: "content-type",
            }),
            invalidatesTags: (_result, error, { accountId }) => (error ? [] : tags(accountId)),
        }),
    }),
});

export const {
    useAccountCardsQuery,
    useMyCardsQuery,
    useMemberOverviewCardsQuery,
    useAccountCardQuery,
    useCardSpendingLimitUsageQuery,
    useCardTransactionsQuery,
    useCardAuthorizationsQuery,
    useCardAuthorizationQuery,
    useCardDisputesQuery,
    useCreateCardMutation,
    useEditCardMutation,
    useReplaceCardMutation,
    useDeleteCardMutation,
    useSimulateCardPaymentMutation,
} = cardsApi;
