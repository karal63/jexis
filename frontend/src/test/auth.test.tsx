import { describe, it, expect, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import { createAppStore } from "@/app/store";
import { LoginForm } from "@/features/auth/ui/LoginForm";
import { authApi } from "@/features/auth/api/authApi";
import { sessionReceived } from "@/features/auth/model/sessionSlice";
import { sessionEnded } from "@/shared/api/sessionEvents";
import { signupSchema, toSignupRequest } from "@/features/auth/model/signup.schema";
import { baseApi } from "@/shared/api/baseApi";
import { SessionProvider } from "@/app/providers/SessionProvider";
import App from "@/app/App";
const user = {
    id: "user-1",
    firstName: "Sam",
    lastName: "Test",
    email: "sam@example.com",
    phoneNumber: null,
    roles: ["USER"],
    isActivated: true,
    createdAt: "",
    updatedAt: "",
};
const json = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
function mockFetch(handler: (request: Request) => Response | Promise<Response>) {
    return vi
        .spyOn(globalThis, "fetch")
        .mockImplementation((input) => Promise.resolve(handler(input as Request)));
}
function mountForm(onSuccess = vi.fn()) {
    const store = createAppStore();
    render(
        <Provider store={store}>
            <MemoryRouter>
                <LoginForm onSuccess={onSuccess} />
            </MemoryRouter>
        </Provider>,
    );
    return { store, onSuccess };
}
async function fillLogin() {
    const browser = userEvent.setup();
    await browser.type(screen.getByLabelText("Email address"), user.email);
    await browser.type(screen.getByLabelText("Password", { exact: true }), "password123");
    await browser.click(screen.getByRole("button", { name: /sign in/i }));
}
describe("auth forms", () => {
    it.each([false, true])(
        "waits for the second factor before signing in (recovery = %s)",
        async (recovery) => {
            const fetch = mockFetch((request) =>
                request.url.endsWith("/auth/login")
                    ? json({ status: "MFA_REQUIRED" }, 202)
                    : json(user),
            );
            const { store, onSuccess } = mountForm();
            await fillLogin();
            expect(await screen.findByLabelText("6-digit code from your app")).toHaveFocus();
            expect(screen.queryByRole("button", { name: "Verify" })).toBeNull();
            expect(store.getState().session.user).toBeNull();
            expect(onSuccess).not.toHaveBeenCalled();
            const code = recovery ? "ABCD-EFGH-IJKL-MNOP" : "012345";
            if (recovery) {
                await userEvent.click(screen.getByText("Use a recovery code"));
                expect(screen.getByLabelText("Recovery code")).toHaveFocus();
            }
            await userEvent.keyboard(code);
            if (recovery) {
                expect(fetch).toHaveBeenCalledTimes(1);
                await userEvent.click(screen.getByRole("button", { name: "Verify" }));
            }
            await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(recovery));
            expect(fetch).toHaveBeenCalledTimes(2);
            const verify = fetch.mock.calls[1][0] as Request;
            expect(verify.url).toMatch(/\/auth\/2fa\/verify$/);
            expect(verify.headers.get("X-Jexis-Action")).toBe("two-factor");
            expect(await verify.json()).toEqual({
                code,
                method: recovery ? "RECOVERY_CODE" : "TOTP",
            });
            expect(store.getState().session.user).toEqual(user);
            expect(JSON.stringify(store.getState())).not.toContain(code);
        },
    );
    it("submits only complete codes and lets a pasted code retry a rejected one", async () => {
        const browser = userEvent.setup();
        const fetch = mockFetch(async (request) => {
            if (request.url.endsWith("/auth/login")) return json({ status: "MFA_REQUIRED" }, 202);
            const { code } = await request.json();
            return code === "012345" ? json(user) : json({ code: "MFA_INVALID" }, 400);
        });
        const { onSuccess } = mountForm();
        await fillLogin();
        await screen.findByLabelText("6-digit code from your app");
        await browser.click(screen.getByText("Use a recovery code"));
        await browser.click(screen.getByText("Use authenticator app"));
        const activeInput = screen.getByLabelText("6-digit code from your app");
        expect(activeInput).toHaveFocus();
        expect(screen.queryByRole("button", { name: "Verify" })).toBeNull();
        await browser.keyboard("12345");
        expect(fetch).toHaveBeenCalledTimes(1);
        await browser.keyboard("6");
        await screen.findByRole("alert");
        expect(fetch).toHaveBeenCalledTimes(2);
        expect(activeInput).toHaveValue("");
        await browser.paste("1234567");
        expect(fetch).toHaveBeenCalledTimes(2);
        await browser.keyboard("98");
        await browser.paste("012-345");
        await waitFor(() => expect(onSuccess).toHaveBeenCalledOnce());
        expect(fetch).toHaveBeenCalledTimes(3);
    });

    it("associates validation errors with fields and sends no invalid request", async () => {
        const fetch = mockFetch(() => json(user));
        mountForm();
        await userEvent.click(screen.getByRole("button", { name: /sign in/i }));
        const email = screen.getByLabelText("Email address");
        await waitFor(() => expect(email).toHaveAttribute("aria-invalid", "true"));
        expect(email).toHaveAccessibleDescription("Enter a valid email address.");
        expect(fetch).not.toHaveBeenCalled();
    });
    it("maps server field errors back to the form", async () => {
        mockFetch(() =>
            json(
                {
                    code: "VALIDATION_ERROR",
                    errors: [
                        {
                            field: "email",
                            code: "VALIDATION_EMAIL",
                            message: "Email is unavailable.",
                        },
                    ],
                },
                400,
            ),
        );
        mountForm();
        await fillLogin();
        await waitFor(() =>
            expect(screen.getByLabelText("Email address")).toHaveAccessibleDescription(
                "Enter a valid email address.",
            ),
        );
    });
    it("reports a failed login without attempting token refresh", async () => {
        const fetch = mockFetch(() =>
            json({ code: "INVALID_EMAIL_OR_PASSWORD", message: "Wrong email or password" }, 401),
        );
        const { onSuccess } = mountForm();
        await fillLogin();
        expect(await screen.findByRole("alert")).toHaveTextContent("Invalid email or password.");
        expect(fetch).toHaveBeenCalledTimes(1);
        expect(onSuccess).not.toHaveBeenCalled();
    });
    it("stores the authenticated user and calls the page after success", async () => {
        mockFetch(() => json(user));
        const { store, onSuccess } = mountForm();
        await fillLogin();
        await waitFor(() => expect(onSuccess).toHaveBeenCalledOnce());
        expect(store.getState().session.user?.id).toBe(user.id);
    });
    it("directs a recovered session to authenticator replacement", async () => {
        mockFetch((request) => {
            if (request.url.endsWith("/auth/me")) return json({}, 401);
            if (request.url.endsWith("/auth/refresh")) return json({}, 401);
            if (request.url.endsWith("/auth/login")) return json({ status: "MFA_REQUIRED" }, 202);
            if (request.url.endsWith("/auth/2fa/verify")) return json(user);
            if (request.url.endsWith("/me/2fa"))
                return json({ enabled: true, recovered: true, remaining: 9 });
            return json({}, 404);
        });
        render(
            <Provider store={createAppStore()}>
                <MemoryRouter initialEntries={["/login"]}>
                    <App />
                </MemoryRouter>
            </Provider>,
        );
        await screen.findByLabelText("Email address");
        await fillLogin();
        await userEvent.click(await screen.findByText("Use a recovery code"));
        await userEvent.type(screen.getByLabelText("Recovery code"), "ABCD-EFGH-IJKL-MNOP");
        await userEvent.click(screen.getByRole("button", { name: "Verify" }));
        await userEvent.click(await screen.findByRole("button", { name: "Change authenticator" }));
        expect(screen.getByLabelText("Current password")).toBeInTheDocument();
        expect(screen.queryByLabelText("6-digit code from your app")).toBeNull();
    });

    it("validates signup rules and omits confirmation from the API payload", () => {
        const values = {
            firstName: " Sam ",
            lastName: "Test",
            email: user.email,
            phoneNumber: "",
            password: "password123",
            confirmPassword: "password123",
        };
        expect(signupSchema.safeParse({ ...values, firstName: "x".repeat(101) }).success).toBe(
            false,
        );
        expect(signupSchema.safeParse({ ...values, phoneNumber: "abc" }).success).toBe(false);
        expect(signupSchema.safeParse({ ...values, confirmPassword: "different" }).success).toBe(
            false,
        );
        expect(toSignupRequest(signupSchema.parse(values))).toEqual({
            firstName: "Sam",
            lastName: "Test",
            email: user.email,
            phoneNumber: null,
            password: "password123",
        });
    });
});
describe("session lifecycle", () => {
    it.each(["logout", "logoutEverywhere"] as const)(
        "synchronizes %s between tabs and clears cached data",
        async (action) => {
            mockFetch(() => new Response(null, { status: 204 }));
            const first = createAppStore();
            const second = createAppStore();
            for (const store of [first, second]) {
                store.dispatch(sessionReceived(user));
                await store.dispatch(authApi.util.upsertQueryData("currentUser", undefined, user));
                render(
                    <Provider store={store}>
                        <SessionProvider>Signed in</SessionProvider>
                    </Provider>,
                );
            }
            await act(async () => {
                await first.dispatch(authApi.endpoints[action].initiate()).unwrap();
            });
            await waitFor(() => expect(second.getState().session.status).toBe("anonymous"));
            for (const store of [first, second]) {
                expect(store.getState().session.user).toBeNull();
                expect(Object.keys(store.getState().api.queries)).toHaveLength(0);
            }
        },
    );

    it("marks hidden and idle requests as background until another interaction", async () => {
        const activity: (string | null)[] = [];
        mockFetch((request) => {
            activity.push(request.headers.get("X-Jexis-Activity"));
            return json([]);
        });
        const store = createAppStore();
        store.dispatch(sessionReceived(user));
        render(
            <Provider store={store}>
                <SessionProvider>Signed in</SessionProvider>
            </Provider>,
        );
        const load = () =>
            store
                .dispatch(
                    authApi.endpoints.getSessions.initiate(undefined, {
                        forceRefetch: true,
                        subscribe: false,
                    }),
                )
                .unwrap();
        const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
        await load();
        hidden.mockReturnValue(false);
        const now = Date.now();
        const clock = vi.spyOn(Date, "now").mockReturnValue(now);
        window.dispatchEvent(new Event("pointerdown"));
        clock.mockReturnValue(now + 61_000);
        await load();
        window.dispatchEvent(new Event("keydown"));
        await load();
        expect(activity).toEqual(["background", "background", null]);
    });

    it("restores the session on reload and logs out through the server", async () => {
        mockFetch((request) =>
            request.url.endsWith("/logout") ? new Response(null, { status: 204 }) : json(user),
        );
        const store = createAppStore();
        render(
            <Provider store={store}>
                <MemoryRouter initialEntries={["/app/accounts"]}>
                    <App />
                </MemoryRouter>
            </Provider>,
        );
        expect(await screen.findByRole("heading", { name: "All accounts" })).toBeInTheDocument();
        await userEvent.click(screen.getByRole("button", { name: "Sign out" }));
        expect(await screen.findByRole("heading", { name: "Welcome back" })).toBeInTheDocument();
        expect(store.getState().session.user).toBeNull();
    });
    it("keeps the user signed in when server logout fails", async () => {
        mockFetch((request) => (request.url.endsWith("/logout") ? json({}, 503) : json(user)));
        const store = createAppStore();
        render(
            <Provider store={store}>
                <MemoryRouter initialEntries={["/app/accounts"]}>
                    <App />
                </MemoryRouter>
            </Provider>,
        );
        await screen.findByRole("heading", { name: "All accounts" });
        await userEvent.click(screen.getByRole("button", { name: "Sign out" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong");
        expect(store.getState().session.status).toBe("authenticated");
    });
    it("redirects anonymous visitors away from the protected workspace", async () => {
        mockFetch(() => json({}, 401));
        const store = createAppStore();
        render(
            <Provider store={store}>
                <MemoryRouter initialEntries={["/app"]}>
                    <App />
                </MemoryRouter>
            </Provider>,
        );
        expect(await screen.findByRole("heading", { name: "Welcome back" })).toBeInTheDocument();
        expect(store.getState().session.status).toBe("anonymous");
    });
    it("refreshes once for concurrent expired requests and retries both", async () => {
        let refreshed = false;
        let refreshCount = 0;
        mockFetch(async (request) => {
            if (request.url.endsWith("/refresh")) {
                refreshCount++;
                await new Promise((resolve) => setTimeout(resolve, 20));
                refreshed = true;
                return json(user);
            }
            return refreshed ? json(user) : json({}, 401);
        });
        const store = createAppStore();
        const extra = baseApi.injectEndpoints({
            endpoints: (builder) => ({
                otherUser: builder.query<typeof user, void>({ query: () => "/other" }),
            }),
        });
        const first = store.dispatch(authApi.endpoints.currentUser.initiate());
        const second = store.dispatch(extra.endpoints.otherUser.initiate());
        await expect(first.unwrap()).resolves.toEqual(user);
        await expect(second.unwrap()).resolves.toEqual(user);
        expect(refreshCount).toBe(1);
        first.unsubscribe();
        second.unsubscribe();
        store.dispatch(baseApi.util.resetApiState());
    });
    it("serializes rotating refresh cookies across stores with Web Locks", async () => {
        let queue = Promise.resolve();
        const lock = vi.fn((_name: string, task: () => Promise<void>) => {
            queue = queue.then(task);
            return queue;
        });
        const original = Object.getOwnPropertyDescriptor(navigator, "locks");
        Object.defineProperty(navigator, "locks", { value: { request: lock }, configurable: true });
        try {
            let inFlight = 0;
            let peak = 0;
            let requests = 0;
            mockFetch(async (request) => {
                if (!request.url.endsWith("/refresh"))
                    return ++requests <= 2 ? json({}, 401) : json(user);
                peak = Math.max(peak, ++inFlight);
                await new Promise((resolve) => setTimeout(resolve, 10));
                inFlight--;
                return json(user);
            });
            const results = await Promise.all(
                [createAppStore(), createAppStore()].map((store) =>
                    store
                        .dispatch(
                            authApi.endpoints.currentUser.initiate(undefined, { subscribe: false }),
                        )
                        .unwrap(),
                ),
            );
            expect(results).toEqual([user, user]);
            expect(lock).toHaveBeenCalledTimes(2);
            expect(peak).toBe(1);
        } finally {
            if (original) Object.defineProperty(navigator, "locks", original);
            else Reflect.deleteProperty(navigator, "locks");
        }
    });

    it("ends the session and clears cached resources when refresh is rejected", async () => {
        const store = createAppStore();
        store.dispatch(sessionReceived(user));
        await store.dispatch(authApi.util.upsertQueryData("currentUser", undefined, user));
        mockFetch(() => json({}, 401));
        await store.dispatch(
            authApi.endpoints.currentUser.initiate(undefined, {
                forceRefetch: true,
                subscribe: false,
            }),
        );
        expect(store.getState().session.status).toBe("anonymous");
        expect(Object.keys(store.getState().api.queries)).toHaveLength(0);
    });
    it("keeps the session on transient refresh failure", async () => {
        mockFetch((request) => json({}, request.url.endsWith("/refresh") ? 503 : 401));
        const store = createAppStore();
        store.dispatch(sessionReceived(user));
        await store.dispatch(
            authApi.endpoints.currentUser.initiate(undefined, { subscribe: false }),
        );
        expect(store.getState().session.status).toBe("authenticated");
        store.dispatch(sessionEnded());
    });
});
