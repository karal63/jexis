import { baseApi } from "@/shared/api/baseApi";

export interface SavedPaymentMethod {
    id: string;
    type: string;
    brand?: string | null;
    last4?: string | null;
    expMonth?: string | null;
    expYear?: string | null;
    walletType?: string | null;
    createdAt?: string | null;
}

const paymentMethodsApi = baseApi.injectEndpoints({
    endpoints: (builder) => ({
        paymentMethods: builder.query<SavedPaymentMethod[], void>({
            query: () => ({ url: "/me/payment-methods", cache: "no-store" }),
            providesTags: ["PaymentMethods"],
        }),
        startPaymentMethodSetup: builder.mutation<string, void>({
            query: () => ({
                url: "/me/payment-methods/setup",
                method: "POST",
                responseHandler: "content-type",
            }),
        }),
        removePaymentMethod: builder.mutation<void, string>({
            query: (id) => ({
                url: `/me/payment-methods/${encodeURIComponent(id)}`,
                method: "DELETE",
            }),
            invalidatesTags: (_result, error) =>
                !error || error.status === 404 ? ["PaymentMethods"] : [],
        }),
    }),
});

export const {
    usePaymentMethodsQuery,
    useStartPaymentMethodSetupMutation,
    useRemovePaymentMethodMutation,
} = paymentMethodsApi;
