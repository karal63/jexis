import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { MemoryRouter, useLocation, useNavigate } from "react-router-dom";
import App from "@/app/App";
import { createAppStore } from "@/app/store";
import { sessionReceived } from "@/features/auth/model/sessionSlice";
import { sessionEnded } from "@/shared/api/sessionEvents";
import { accountsApi } from "@/features/accounts/api/accountsApi";

const adminPermissions = ["account.onboarding.manage", "account.members.manage"];
const ownerPermissions = [
    ...adminPermissions,
    "account.settings.manage",
    "account.delete",
    "account.subscription.manage",
];
const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
    });
function Location() {
    const location = useLocation();
    const navigate = useNavigate();
    return (
        <>
            <output data-testid="location">{location.pathname}</output>
            <button onClick={() => navigate("/app/accounts/b/settings")}>Visit account B</button>
            <button onClick={() => navigate("/app/accounts")}>Leave account</button>
            <button onClick={() => navigate("/app/accounts/a/settings")}>Visit account A</button>
        </>
    );
}
function mount(path: string, authenticated = true) {
    const store = createAppStore();
    if (authenticated)
        store.dispatch(
            sessionReceived({
                id: "user",
                firstName: "Sam",
                lastName: "Test",
                email: "sam@example.com",
                phoneNumber: null,
                roles: ["USER"],
                isActivated: true,
                createdAt: "",
                updatedAt: "",
            }),
        );
    if (!authenticated) store.dispatch(sessionEnded());
    render(
        <Provider store={store}>
            <MemoryRouter initialEntries={[path]}>
                <Location />
                <App />
            </MemoryRouter>
        </Provider>,
    );
    return store;
}
function mockRequests(permissions: (id: string) => Response | Promise<Response>) {
    return vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
        const request = input as Request;
        const path = new URL(request.url).pathname;
        const id = path.match(/\/accounts\/([^/]+)/)?.[1] ?? "";
        if (path.endsWith("/permissions")) return permissions(id);
        if (path.endsWith("/accounts/me")) return json({ items: [], totalItems: 0, totalPages: 0 });
        if (path.endsWith("/onboarding"))
            return json({ status: "COMPLETED", externalAccountRequired: false });
        if (path.endsWith("/delete")) return json({ code: "FORBIDDEN" }, 403);
        if (/\/accounts\/[^/]+$/.test(path))
            return json({ id, firstName: "Account", lastName: id, owner: { id: "user" } });
        return json({}, 404);
    });
}

describe("account permissions", () => {
    beforeEach(() => vi.stubEnv("VITE_STRIPE_PUBLISHABLE_KEY", ""));
    afterEach(() => vi.unstubAllEnvs());
    it.each(["settings", "subscription", "external-account", "bank-accounts", "audit-logs"])(
        "redirects member direct visits to %s without privileged requests",
        async (route) => {
            const fetch = mockRequests(() => json([]));
            mount(`/app/accounts/a/${route}`);
            await screen.findByRole("heading", { name: "Account a" });
            expect(screen.getByTestId("location")).toHaveTextContent(/^\/app\/accounts\/a$/);
            expect(screen.queryByRole("link", { name: "Audit logs" })).toBeNull();
            expect(
                fetch.mock.calls.some(([input]) => (input as Request).url.includes("/audit-logs")),
            ).toBe(false);
            await userEvent.click(screen.getByRole("button", { name: "Profile menu" }));
            expect(
                screen.queryByRole("link", { name: "Account settings" }),
            ).not.toBeInTheDocument();
            const profile = within(screen.getByRole("dialog", { name: "Profile menu" }));
            expect(profile.getByText("Sam Test")).toBeInTheDocument();
            expect(profile.getByText("sam@example.com")).toBeInTheDocument();
            expect(profile.getByText("Member")).toBeInTheDocument();
            expect(profile.getByRole("link", { name: "User settings" })).toHaveAttribute(
                "href",
                "/app/settings",
            );
            expect(screen.queryByRole("link", { name: "Subscription" })).not.toBeInTheDocument();
            expect(
                fetch.mock.calls.some(([input]) =>
                    (input as Request).url.endsWith("/active-subscription"),
                ),
            ).toBe(false);
            expect(fetch.mock.calls.some(([input]) => (input as Request).method === "POST")).toBe(
                false,
            );
            expect(
                screen.queryByRole("button", { name: "Delete account" }),
            ).not.toBeInTheDocument();
        },
    );
    it.each([403, 404])(
        "redirects inaccessible accounts (%s) to the account list",
        async (status) => {
            mockRequests(() => json({}, status));
            mount("/app/accounts/a/settings");
            await screen.findByRole("heading", { name: "No accounts yet" });
            expect(screen.getByTestId("location")).toHaveTextContent(/^\/app\/accounts$/);
        },
    );
    it("waits for permissions before requesting account content and supports retry", async () => {
        let resolve!: (response: Response) => void;
        const fetch = mockRequests(
            () =>
                new Promise<Response>((done) => {
                    resolve = done;
                }),
        );
        mount("/app/accounts/a/settings");
        await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
        expect(screen.queryByRole("heading", { name: "Settings" })).not.toBeInTheDocument();
        resolve(json({ message: "Temporary failure" }, 500));
        await screen.findByRole("alert");
        await userEvent.click(screen.getByRole("button", { name: "Try again" }));
        await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
        resolve(json([]));
        await screen.findByRole("heading", { name: "Account a" });
    });
    it.each(["settings", "bank-accounts", "subscription"])(
        "redirects account admins away from %s and hides subscription navigation",
        async (route) => {
            const fetch = mockRequests(() => json(adminPermissions));
            mount(`/app/accounts/a/${route}`);
            await screen.findByRole("heading", { name: "Account a" });
            expect(screen.getByTestId("location")).toHaveTextContent(/^\/app\/accounts\/a$/);
            expect(screen.queryByRole("link", { name: "Bank accounts" })).not.toBeInTheDocument();
            await userEvent.click(screen.getByRole("button", { name: "Profile menu" }));
            const profile = within(screen.getByRole("dialog", { name: "Profile menu" }));
            expect(profile.getByText("Admin")).toBeInTheDocument();
            expect(
                profile.queryByRole("link", { name: "Account settings" }),
            ).not.toBeInTheDocument();
            expect(profile.queryByRole("link", { name: "Subscription" })).not.toBeInTheDocument();
            expect(screen.queryByRole("link", { name: "Upgrade" })).not.toBeInTheDocument();
            expect(
                fetch.mock.calls.some(([input]) =>
                    /\/(bank-account-session|linked-bank-accounts|external-accounts|active-subscription|plans)\b/.test(
                        (input as Request).url,
                    ),
                ),
            ).toBe(false);
        },
    );
    it("shows account settings, bank accounts and subscription navigation to the owner", async () => {
        mockRequests(() => json(ownerPermissions));
        mount("/app/accounts/a/settings");
        await screen.findByRole("heading", { name: "Settings" });
        expect(screen.getByRole("button", { name: "Delete account" })).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Bank accounts" })).toBeInTheDocument();
        await userEvent.click(screen.getByRole("button", { name: "Profile menu" }));
        const profile = within(screen.getByRole("dialog", { name: "Profile menu" }));
        expect(profile.getByRole("link", { name: "Account settings" })).toBeInTheDocument();
        expect(profile.getByRole("link", { name: "Subscription" })).toHaveAttribute(
            "href",
            "/app/accounts/a/subscription",
        );
        expect(profile.getByText("Owner")).toBeInTheDocument();
    });
    it("does not reuse permissions when switching accounts", async () => {
        mockRequests((id) => json(id === "a" ? ownerPermissions : adminPermissions));
        mount("/app/accounts/a/settings");
        await screen.findByRole("heading", { name: "Settings" });
        await userEvent.click(screen.getByRole("button", { name: "Visit account B" }));
        await screen.findByRole("heading", { name: "Account b" });
        expect(screen.queryByRole("heading", { name: "Settings" })).not.toBeInTheDocument();
    });
    it("waits for fresh permissions on cached account re-entry", async () => {
        let next: () => Response | Promise<Response> = () => json(ownerPermissions);
        const fetch = mockRequests(() => next());
        mount("/app/accounts/a/settings");
        await screen.findByRole("heading", { name: "Settings" });
        await userEvent.click(screen.getByRole("button", { name: "Leave account" }));
        await screen.findByRole("heading", { name: "No accounts yet" });
        let resolve!: (response: Response) => void;
        next = () =>
            new Promise<Response>((done) => {
                resolve = done;
            });
        await userEvent.click(screen.getByRole("button", { name: "Visit account A" }));
        await waitFor(() =>
            expect(
                fetch.mock.calls.filter(([input]) =>
                    (input as Request).url.endsWith("/permissions"),
                ),
            ).toHaveLength(2),
        );
        expect(screen.queryByRole("heading", { name: "Settings" })).not.toBeInTheDocument();
        resolve(json([]));
        await screen.findByRole("heading", { name: "Account a" });
    });
    it("retains a failed operation's form when revalidation confirms access", async () => {
        const fetch = mockRequests(() => json(ownerPermissions));
        const store = mount("/app/accounts/a/settings");
        await screen.findByRole("heading", { name: "Settings" });
        await userEvent.click(screen.getByRole("button", { name: "Delete account" }));
        const dialog = screen.getByRole("alertdialog");
        await store.dispatch(accountsApi.endpoints.deleteAccount.initiate("a"));
        await waitFor(() =>
            expect(
                fetch.mock.calls.filter(([input]) =>
                    (input as Request).url.endsWith("/permissions"),
                ),
            ).toHaveLength(2),
        );
        await waitFor(() =>
            expect(
                accountsApi.endpoints.accountPermissions.select("a")(store.getState()).status,
            ).toBe("fulfilled"),
        );
        expect(screen.getByRole("alertdialog")).toBe(dialog);
    });
    it("refreshes permissions after a forbidden operation and redirects when revoked", async () => {
        let permissions = ownerPermissions;
        const fetch = mockRequests(() => json(permissions));
        const store = mount("/app/accounts/a/settings");
        await screen.findByRole("heading", { name: "Settings" });
        permissions = adminPermissions;
        await store.dispatch(accountsApi.endpoints.deleteAccount.initiate("a"));
        await screen.findByRole("heading", { name: "Account a" });
        expect(
            fetch.mock.calls.filter(([input]) => (input as Request).url.endsWith("/permissions")),
        ).toHaveLength(2);
    });
    it("revalidates on focus and clears cached permissions on logout", async () => {
        let permissions = ownerPermissions;
        mockRequests(() => json(permissions));
        const store = mount("/app/accounts/a/settings");

        await screen.findByRole("heading", { name: "Settings" });
        permissions = [];
        store.dispatch(accountsApi.internalActions.onFocus());
        await screen.findByRole("heading", { name: "Account a" });
        store.dispatch(sessionEnded());
        expect(
            accountsApi.endpoints.accountPermissions.select("a")(store.getState()).data,
        ).toBeUndefined();
    });
    it("preserves the login redirect for guests", async () => {
        const fetch = mockRequests(() => json([]));
        mount("/app/accounts/a/settings", false);
        await waitFor(() => expect(screen.getByTestId("location")).toHaveTextContent("/login"));
        expect(
            fetch.mock.calls.some(([input]) => (input as Request).url.endsWith("/permissions")),
        ).toBe(false);
    });
});
