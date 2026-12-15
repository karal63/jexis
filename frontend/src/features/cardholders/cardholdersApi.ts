import { baseApi } from "@/shared/api/baseApi";
import type { ListPage, ListQuery } from "@/shared/lib/useServerList";

export const cardholderStatuses = ["active", "inactive"] as const;
export type CardholderStatus = (typeof cardholderStatuses)[number];

export interface Cardholder {
    id: string;
    user: { id: string; firstName: string; lastName: string; email: string };
    member?: { id: string; effectiveDisplayName: string };
    status: CardholderStatus;
    billingAddressLine1: string;
    billingAddressLine2: string | null;
    billingCity: string;
    billingState: string;
    billingCountry: string;
    billingPostalCode: string;
    createdAt: string;
}

export type BillingAddress = {
    line1: string;
    line2: string;
    city: string;
    state: string;
    country: string;
    postalCode: string;
};

type CreateCardholder = {
    accountId: string;
    userId: string;
    addressLine1: string;
    addressLine2?: string;
    city: string;
    state: string;
    country: string;
    postalCode: string;
    dateOfBirth: string;
    acceptsIssuingTerms: boolean;
    invitation?: string;
};

type CardholderKey = { accountId: string; cardholderId: string };
type UpdateCardholder = CardholderKey & {
    billingAddress: BillingAddress;
    status: CardholderStatus;
};

const accountCardholders = (accountId: string) => `/accounts/${accountId}/card-holders`;
const cardholderPath = ({ accountId, cardholderId }: CardholderKey) =>
    `${accountCardholders(accountId)}/${cardholderId}`;
const tags = (id: string) => [{ type: "AccountCardholders" as const, id }];

const cardholdersApi = baseApi.injectEndpoints({
    endpoints: (builder) => ({
        accountCardholders: builder.query<
            ListPage<Cardholder>,
            { accountId: string; params: ListQuery }
        >({
            query: ({ accountId, params }) => ({ url: accountCardholders(accountId), params }),
            providesTags: (_result, _error, { accountId, params }) =>
                params.walletId
                    ? [
                          ...tags(accountId),
                          { type: "AccountCards", id: accountId },
                          { type: "AccountWallets", id: accountId },
                      ]
                    : tags(accountId),
        }),
        accountCardholder: builder.query<Cardholder, CardholderKey>({
            query: cardholderPath,
            providesTags: (_result, _error, { accountId }) => tags(accountId),
        }),
        createCardholder: builder.mutation<Cardholder, CreateCardholder>({
            query: (body) => ({ url: "/card-holder/create", method: "POST", body }),
            invalidatesTags: (_result, error, { accountId }) => (error ? [] : tags(accountId)),
        }),
        createCardholderInvitation: builder.mutation<
            { token: string },
            { accountId: string; userId: string }
        >({
            query: ({ accountId, userId }) => ({
                url: `${accountCardholders(accountId)}/invitations/${userId}`,
                method: "POST",
            }),
        }),
        updateCardholder: builder.mutation<Cardholder, UpdateCardholder>({
            query: ({ billingAddress, status, ...key }) => ({
                url: `${cardholderPath(key)}/edit`,
                method: "PATCH",
                body: { billingAddress, status },
            }),
            invalidatesTags: (_result, error, { accountId }) => (error ? [] : tags(accountId)),
        }),
        deleteCardholder: builder.mutation<void, CardholderKey>({
            query: (key) => ({ url: `${cardholderPath(key)}/delete`, method: "POST" }),
            invalidatesTags: (_result, error, { accountId }) => (error ? [] : tags(accountId)),
        }),
    }),
});

export const {
    useAccountCardholdersQuery,
    useAccountCardholderQuery,
    useCreateCardholderMutation,
    useCreateCardholderInvitationMutation,
    useUpdateCardholderMutation,
    useDeleteCardholderMutation,
} = cardholdersApi;
