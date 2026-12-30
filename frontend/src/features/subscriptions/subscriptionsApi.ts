import type { ListPage } from "@/shared/lib/useServerList";
import { baseApi } from "@/shared/api/baseApi";
import type { SavedPaymentMethod } from "@/features/paymentMethods/paymentMethodsApi";

export interface PlanPrice {
    id?: string;
    currency: string;
    unitAmount: number;
    interval: "day" | "week" | "month" | "year";
    intervalCount: number;
    active?: boolean;
}

export interface PlanLimit {
    resource: "CARDS" | "MEMBERS" | "CARDHOLDERS" | "WALLETS";
    limit: string;
}

export interface SubscriptionPlan {
    limits?: PlanLimit[];
    id: string;
    code: string;
    name: string;
    description: string | null;
    defaultPrice: PlanPrice | null;
    prices?: PlanPrice[];
}

export type PlanChange = "UPGRADE" | "DOWNGRADE" | "CHANGE_INTERVAL";

export interface AccountSubscriptionPlan {
    limits?: PlanLimit[];
    id: string;
    name: string;
    currentPlanName?: string | null;
    code: string;
    subscriptionId: string;
    status: "INCOMPLETE" | "ACTIVE" | "TRIALING" | "PAST_DUE" | "UNPAID" | "PAUSED";
    currentPeriodEnd: string | null;
    cancelAtPeriodEnd: boolean;
    canCancel: boolean;
    planChanges: Partial<Record<string, "UPGRADE" | "DOWNGRADE">>;
    priceId?: string | null;
    priceInterval?: PlanPrice["interval"] | null;
    priceChanges?: Partial<Record<string, PlanChange>>;
    payableInvoiceId?: string | null;
    canChangePaymentMethod?: boolean;
}

export interface SubscriptionInvoice {
    id: string;
    subscriptionId: string;
    invoiceNumber: string | null;
    createdAt: string;
    amountPaid: number;
    amountDue: number | null;
    amountRemaining: number | null;
    currency: string;
    status: "PAID" | "OPEN";
    invoicePdf: string | null;
    hostedInvoiceUrl: string | null;
}

interface InvoiceQuery {
    accountId: string;
    page: number;
    pageSize: number;
    status?: string;
    from?: string;
    to?: string;
}

const subscriptionsApi = baseApi.injectEndpoints({
    endpoints: (builder) => ({
        subscriptionPlans: builder.query<SubscriptionPlan[], void>({
            query: () => "/plans",
        }),
        accountSubscriptionPlan: builder.query<AccountSubscriptionPlan | null, string>({
            query: (accountId) => ({
                url: `/accounts/${accountId}/active-subscription`,
                cache: "no-store",
            }),
            providesTags: (_result, _error, id) => [{ type: "AccountSubscription", id }],
        }),
        startSubscriptionCheckout: builder.mutation<
            string | null,
            { accountId: string; planId: string; priceId?: string }
        >({
            query: (body) => ({
                url: "/subscriptions/checkout",
                method: "POST",
                body,
                responseHandler: "content-type",
            }),
            transformResponse: (body: string, meta) =>
                meta?.response?.status === 204 ? null : body,
            invalidatesTags: (result, error, { accountId }) => {
                if (!error && result === null)
                    return [{ type: "AccountSubscription", id: accountId }];
                return error?.status === 403 ? [{ type: "AccountPermissions", id: accountId }] : [];
            },
        }),
        cancelSubscription: builder.mutation<void, { accountId: string; subscriptionId: string }>({
            query: ({ subscriptionId }) => ({
                url: `/subscriptions/${subscriptionId}/cancel`,
                method: "POST",
            }),
            invalidatesTags: (_result, error, { accountId }) => {
                if (!error) return [{ type: "AccountSubscription", id: accountId }];
                return error.status === 403 ? [{ type: "AccountPermissions", id: accountId }] : [];
            },
        }),
        subscriptionPaymentMethod: builder.query<SavedPaymentMethod | null, string>({
            query: (id) => ({ url: `/subscriptions/${id}/payment-method`, cache: "no-store" }),
            providesTags: (_result, _error, id) => [{ type: "SubscriptionPaymentMethod", id }],
        }),
        changeSubscriptionPaymentMethod: builder.mutation<
            void,
            { accountId: string; subscriptionId: string; paymentMethodId: string }
        >({
            query: ({ subscriptionId, paymentMethodId }) => ({
                url: `/subscriptions/${subscriptionId}/payment-method`,
                method: "POST",
                body: { paymentMethodId },
            }),
            invalidatesTags: (_result, error, { accountId, subscriptionId }) => {
                if (!error) return [{ type: "SubscriptionPaymentMethod", id: subscriptionId }];
                return error.status === 403 ? [{ type: "AccountPermissions", id: accountId }] : [];
            },
        }),
        accountInvoices: builder.query<ListPage<SubscriptionInvoice>, InvoiceQuery>({
            query: ({ accountId, ...params }) => ({
                url: `/accounts/${accountId}/invoices`,
                params,
                cache: "no-store",
            }),
            providesTags: (_result, _error, { accountId }) => [
                { type: "AccountInvoices", id: accountId },
            ],
        }),
        paySubscriptionInvoice: builder.mutation<void, { accountId: string; invoiceId: string }>({
            query: ({ invoiceId }) => ({
                url: `/invoices/pay/${invoiceId}`,
                method: "POST",
            }),
            invalidatesTags: (_result, error, { accountId }) => {
                if (!error || error.status === 409)
                    return [
                        { type: "AccountSubscription", id: accountId },
                        { type: "AccountInvoices", id: accountId },
                    ];
                return error.status === 403 ? [{ type: "AccountPermissions", id: accountId }] : [];
            },
        }),
    }),
});

export const {
    useSubscriptionPlansQuery,
    useAccountSubscriptionPlanQuery,
    useStartSubscriptionCheckoutMutation,
    useCancelSubscriptionMutation,
    useSubscriptionPaymentMethodQuery,
    useChangeSubscriptionPaymentMethodMutation,
    useAccountInvoicesQuery,
    usePaySubscriptionInvoiceMutation,
} = subscriptionsApi;
