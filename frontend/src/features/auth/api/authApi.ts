import { baseApi } from "@/shared/api/baseApi";
import { sessionReceived } from "../model/sessionSlice";
import type { ActiveSession, AuthUser, LoginRequest, SignupRequest } from "./auth.types";

const revokeHeaders = { "X-Jexis-Action": "revoke-session" };

export const authApi = baseApi.injectEndpoints({
    endpoints: (builder) => ({
        currentUser: builder.query<AuthUser, void>({ query: () => "/auth/me" }),

        twoFactorStatus: builder.query<
            {
                enabled: boolean;
                enabledAt: string | null;
                remaining: number;
                recovered: boolean;
            },
            void
        >({
            query: () => ({ url: "/me/2fa", cache: "no-store" }),
            keepUnusedDataFor: 0,
        }),
        login: builder.mutation<AuthUser | { status: "MFA_REQUIRED" }, LoginRequest>({
            query: (body) => ({ url: "/auth/login", method: "POST", body }),
            async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
                try {
                    const { data } = await queryFulfilled;
                    if (!("status" in data)) dispatch(sessionReceived(data));
                } catch {
                    /* Form owns request errors. */
                }
            },
        }),

        signup: builder.mutation<AuthUser, SignupRequest>({
            query: (body) => ({ url: "/auth/signup", method: "POST", body }),
            async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
                try {
                    const { data } = await queryFulfilled;
                    dispatch(sessionReceived(data));
                } catch {
                    /* Form owns request errors. */
                }
            },
        }),

        forgotPassword: builder.mutation<string, { email: string }>({
            query: (body) => ({
                url: "/auth/forgot-password",
                method: "POST",
                body,
                responseHandler: "text",
            }),
        }),

        resendActivationEmail: builder.mutation<void, void>({
            query: () => ({ url: "/me/activation-email", method: "POST" }),
        }),

        requestPasswordChange: builder.mutation<string, void>({
            query: () => ({
                url: "/users/change-password",
                method: "POST",
                responseHandler: "content-type",
            }),
        }),

        resetPassword: builder.mutation<string, { token: string; password: string }>({
            query: (body) => ({
                url: "/users/reset-password/confirm",
                method: "POST",
                body,
                responseHandler: (response) =>
                    response.headers.get("content-type")?.includes("application/json")
                        ? response.json()
                        : response.text(),
            }),
        }),

        getSessions: builder.query<ActiveSession[], void>({
            query: () => "/me/sessions",
            providesTags: ["Sessions"],
            keepUnusedDataFor: 0,
        }),

        revokeSession: builder.mutation<void, string>({
            query: (id) => ({
                url: `/me/sessions/${encodeURIComponent(id)}`,
                method: "DELETE",
                headers: revokeHeaders,
            }),
            invalidatesTags: (_result, error) => (error ? [] : ["Sessions"]),
        }),

        logoutEverywhere: builder.mutation<void, void>({
            query: () => ({ url: "/me/sessions", method: "DELETE", headers: revokeHeaders }),
        }),

        logout: builder.mutation<void, void>({
            query: () => ({ url: "/auth/logout", method: "POST" }),
        }),
    }),
});
export const {
    useCurrentUserQuery,
    useLoginMutation,
    useSignupMutation,
    useForgotPasswordMutation,
    useResendActivationEmailMutation,
    useRequestPasswordChangeMutation,
    useResetPasswordMutation,
    useGetSessionsQuery,
    useRevokeSessionMutation,
    useLogoutEverywhereMutation,
    useLogoutMutation,
} = authApi;
