import i18n from "@/shared/i18n";
import { baseApi } from "@/shared/api/baseApi";
import { authApi } from "@/features/auth/api/authApi";
import { profileApi } from "@/features/profile/api/profileApi";
import { sessionEnded } from "@/shared/api/sessionEvents";
import { describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import App from "@/app/App";
import { createAppStore } from "@/app/store";
import { sessionReceived } from "@/features/auth/model/sessionSlice";

const accountUser = {
    id: "user-1",
    firstName: "Sam",
    lastName: "Taylor",
    email: "sam@example.com",
    phoneNumber: "+48 512 345 678",
    roles: ["USER"],
    isActivated: true,
    createdAt: "",
    updatedAt: "",
};

function mount(user = accountUser, path = "/app/settings") {
    const store = createAppStore();
    store.dispatch(sessionReceived(user));
    render(
        <Provider store={store}>
            <MemoryRouter initialEntries={[path]}>
                <App />
            </MemoryRouter>
        </Provider>,
    );
    return store;
}

describe("session settings", () => {
    const current = {
        id: "local",
        browser: "Chrome",
        operatingSystem: "macOS",
        deviceType: "DESKTOP",
        current: true,
        createdAt: "2026-03-01T10:00:00Z",
        lastActiveAt: new Date().toISOString(),
    };
    const remote = {
        ...current,
        id: "remote",
        browser: "Safari",
        operatingSystem: "iOS",
        deviceType: "MOBILE",
        current: false,
        lastActiveAt: new Date(Date.now() - 2 * 3600_000).toISOString(),
    };
    const path = "/app/settings?tab=sessions";

    it("loads on demand, confirms the chosen session and refetches without signing out here", async () => {
        let deleted = false;
        const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
            const request = input as Request;
            if (request.method === "DELETE") {
                deleted = true;
                return new Response(null, { status: 204 });
            }
            return Response.json(deleted ? [current] : [current, remote]);
        });
        const store = mount();
        const browser = userEvent.setup();
        const tab = await screen.findByRole("tab", { name: "Sessions" });
        expect(fetch).not.toHaveBeenCalled();
        await browser.click(tab);
        const rows = await screen.findAllByRole("listitem");
        expect(rows[0]).toHaveTextContent("Chrome on macOS");
        expect(rows[0]).toHaveTextContent("This device");
        expect(rows[0]).toHaveTextContent("Active in the last 5 minutes");
        expect(within(rows[0]).queryByRole("button")).toBeNull();
        expect(rows[1]).toHaveTextContent("Last active 2 hours ago");
        expect(rows[1]).toHaveTextContent("Signed in");
        const button = within(rows[1]).getByRole("button", { name: "Sign out of Safari on iOS" });
        await browser.click(button);
        await browser.click(screen.getByRole("button", { name: "Cancel" }));
        expect(deleted).toBe(false);
        await browser.click(button);
        const dialog = screen.getByRole("alertdialog");
        expect(dialog).toHaveTextContent("Safari on iOS");
        await browser.click(within(dialog).getByRole("button", { name: "Sign out" }));
        expect(await screen.findByText("Signed out of Safari on iOS.")).toBeVisible();
        await waitFor(() => expect(screen.getAllByRole("listitem")).toHaveLength(1));
        expect(screen.getByText("Signed out of Safari on iOS.")).toHaveFocus();
        const requests = fetch.mock.calls.map(([input]) => input as Request);
        expect(requests.map((req) => [req.method, new URL(req.url).pathname])).toEqual([
            ["GET", "/api/me/sessions"],
            ["DELETE", "/api/me/sessions/remote"],
            ["GET", "/api/me/sessions"],
        ]);
        expect(requests[1].headers.get("X-Jexis-Action")).toBe("revoke-session");
        expect(store.getState().session.user).toEqual(accountUser);
    });

    it("requires confirmation and clears the local session only after successful global logout", async () => {
        let fail = true;
        const fetch = vi
            .spyOn(globalThis, "fetch")
            .mockImplementation(async (input) =>
                (input as Request).method === "GET"
                    ? Response.json([current])
                    : new Response(null, { status: fail ? 503 : 204 }),
            );
        const store = mount(accountUser, path);
        const browser = userEvent.setup();
        await screen.findByText("This device");
        await browser.click(screen.getByRole("button", { name: "Sign out everywhere" }));
        const dialog = within(screen.getByRole("alertdialog"));
        expect(dialog.getByText(/including this one/)).toBeVisible();
        expect(fetch).toHaveBeenCalledTimes(1);
        const confirm = dialog.getByRole("button", { name: "Sign out everywhere" });
        await browser.click(confirm);
        expect(await dialog.findByRole("alert")).toBeVisible();
        expect(store.getState().session.user).toEqual(accountUser);
        fail = false;
        await browser.click(confirm);
        expect(await screen.findByRole("heading", { name: "Welcome back" })).toBeVisible();
        expect(store.getState().session.user).toBeNull();
        const request = fetch.mock.calls.at(-1)?.[0] as Request;
        expect(request.url).toMatch(/\/me\/sessions$/);
        expect(request.method).toBe("DELETE");
        expect(request.headers.get("X-Jexis-Action")).toBe("revoke-session");
    });

    it("supports retry, Polish labels, legacy metadata and revalidation on focus", async () => {
        await i18n.changeLanguage("pl");
        try {
            const fetch = vi
                .spyOn(globalThis, "fetch")
                .mockResolvedValueOnce(Response.json({}, { status: 503 }))
                .mockResolvedValueOnce(
                    Response.json([
                        current,
                        {
                            ...remote,
                            browser: null,
                            operatingSystem: null,
                            deviceType: null,
                            lastActiveAt: null,
                        },
                    ]),
                )
                .mockResolvedValueOnce(Response.json([current, remote]));
            const store = mount(accountUser, path);
            expect(await screen.findByRole("alert")).toHaveTextContent(
                "Nie udało się wczytać sesji.",
            );
            await userEvent.click(screen.getByRole("button", { name: "Spróbuj ponownie" }));
            expect(await screen.findByText("Nieznane urządzenie")).toBeVisible();
            expect(screen.getByText("To urządzenie")).toBeVisible();
            expect(screen.getByRole("button", { name: "Wyloguj się wszędzie" })).toBeVisible();
            act(() => {
                store.dispatch(baseApi.internalActions.onFocus());
            });
            expect(await screen.findByText("Safari na iOS")).toBeVisible();
            expect(fetch).toHaveBeenCalledTimes(3);
        } finally {
            await act(async () => {
                await i18n.changeLanguage("en");
            });
        }
    });
});

describe("settings", () => {
    it("signs out from the settings page", async () => {
        const fetch = vi
            .spyOn(globalThis, "fetch")
            .mockImplementation(async (input) =>
                (input as Request).url.endsWith("/auth/logout")
                    ? new Response(null, { status: 204 })
                    : new Response("Not found", { status: 404 }),
            );
        const store = mount();
        const browser = userEvent.setup();

        await browser.click(await screen.findByRole("button", { name: "Sign out" }));
        expect(await screen.findByRole("heading", { name: "Welcome back" })).toBeInTheDocument();
        expect(store.getState().session.user).toBeNull();
        expect(fetch).toHaveBeenCalledWith(
            expect.objectContaining({
                method: "POST",
                url: expect.stringContaining("/auth/logout"),
                credentials: "include",
            }),
        );
    });

    it("shows logout errors and keeps the user on settings", async () => {
        vi.spyOn(globalThis, "fetch").mockImplementation(async (input) =>
            (input as Request).url.endsWith("/auth/logout")
                ? new Response("Error", { status: 503 })
                : new Response("Not found", { status: 404 }),
        );
        const store = mount();
        const browser = userEvent.setup();

        await browser.click(await screen.findByRole("button", { name: "Sign out" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Unable to connect");
        expect(screen.getByRole("heading", { name: "Settings" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Sign out" })).toBeEnabled();
        expect(store.getState().session.status).toBe("authenticated");
    });

    it("resends the activation email and shares feedback with the account banner", async () => {
        const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
            const request = input as Request;
            if (request.url.endsWith("/me/activation-email")) {
                return new Response(null, { status: 204 });
            }
            return new Response("Not found", { status: 404 });
        });
        const store = mount({ ...accountUser, isActivated: false });
        const browser = userEvent.setup();

        await browser.click(await screen.findByRole("button", { name: "Send activation email" }));
        const confirmation = "Activation email sent. Check your inbox for the latest link.";
        expect(await screen.findByText(confirmation)).toBeInTheDocument();
        const request = fetch.mock.calls[0][0] as Request;
        expect(request.url).toMatch(/\/me\/activation-email$/);
        expect(request.method).toBe("POST");

        await browser.click(screen.getByRole("link", { name: "Back" }));
        await screen.findByRole("heading", { name: "All accounts" });
        expect(screen.getByText(confirmation)).toBeInTheDocument();

        act(() => store.dispatch(sessionReceived(accountUser)));
        expect(screen.queryByRole("button", { name: "Send activation email" })).toBeNull();
    });

    it("switches between available settings tabs", async () => {
        vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("Not found", { status: 404 }));
        mount();
        const browser = userEvent.setup();
        const profile = await screen.findByRole("tab", { name: "Public profile" });
        const appearance = screen.getByRole("tab", { name: "Appearance" });
        const password = screen.getByRole("tab", { name: "Password & authentication" });
        expect(profile).toHaveAttribute("aria-selected", "true");
        expect(screen.getByRole("heading", { name: "Personal info" })).toBeInTheDocument();
        expect(screen.queryByRole("heading", { name: "Preferences" })).not.toBeInTheDocument();
        expect(screen.getByRole("tab", { name: "Billing" })).toBeEnabled();
        expect(screen.getByRole("tab", { name: "Sessions" })).toBeEnabled();

        await browser.click(appearance);
        expect(appearance).toHaveAttribute("aria-selected", "true");
        expect(screen.getByRole("heading", { name: "Currency" })).toBeInTheDocument();
        await browser.keyboard("{ArrowRight}");
        expect(password).toHaveAttribute("aria-selected", "true");
        expect(password).toHaveFocus();
        expect(screen.getByRole("heading", { name: "Change password" })).toBeInTheDocument();
        await browser.keyboard("{Home}");
        expect(profile).toHaveAttribute("aria-selected", "true");
    });

    it("opens Billing directly and refreshes the saved cards after a confirmed removal", async () => {
        let removalAllowed = false;
        let removed = false;
        const card = {
            id: "pm_saved",
            type: "card",
            brand: "visa",
            last4: "4242",
            expMonth: "5",
            expYear: "2029",
        };
        const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
            const request = input as Request;
            if (request.url.endsWith("/me/payment-methods"))
                return Response.json(removed ? [] : [card]);
            if (
                request.url.endsWith("/me/payment-methods/pm_saved") &&
                request.method === "DELETE"
            ) {
                if (!removalAllowed)
                    return Response.json({ code: "PAYMENT_METHOD_IN_USE" }, { status: 409 });
                removed = true;
                return new Response(null, { status: 204 });
            }
            return new Response(null, { status: 404 });
        });
        mount(accountUser, "/app/settings?tab=billing");
        const browser = userEvent.setup();

        expect(await screen.findByRole("heading", { name: "Payment methods" })).toBeInTheDocument();
        expect(screen.getByRole("tab", { name: "Billing" })).toHaveAttribute(
            "aria-selected",
            "true",
        );
        expect(await screen.findByText("Expires 05/2029")).toBeInTheDocument();
        await browser.click(screen.getByRole("button", { name: "Remove Visa •••• 4242" }));
        const dialog = screen.getByRole("alertdialog", { name: "Remove this payment method?" });
        expect(fetch).toHaveBeenCalledTimes(1);
        const confirm = within(dialog).getByRole("button", { name: "Remove" });
        await browser.click(confirm);
        expect(await within(dialog).findByRole("alert")).toHaveTextContent(
            "still used for billing",
        );
        expect(screen.getByText("Visa •••• 4242")).toBeInTheDocument();

        removalAllowed = true;
        await browser.click(confirm);
        expect(await screen.findByText("You have no saved payment methods.")).toBeInTheDocument();
        expect(screen.getByText("Payment method removed.")).toBeInTheDocument();
    });

    it("shows direct cards, wallets, bank accounts, and unknown Stripe payment method types", async () => {
        vi.spyOn(globalThis, "fetch").mockImplementation(async (input) =>
            (input as Request).url.endsWith("/me/payment-methods")
                ? Response.json([
                      { id: "pm_link", type: "link", createdAt: "2026-12-03T19:00:00Z" },
                      { id: "pm_amazon", type: "amazon_pay", createdAt: "2026-12-03T19:01:00Z" },
                      { id: "pm_bank", type: "sepa_debit", createdAt: "2026-12-03T19:02:00Z" },
                      { id: "pm_future", type: "future_wallet", createdAt: "2026-12-03T19:03:00Z" },
                      {
                          id: "pm_google",
                          type: "card",
                          walletType: "google_pay",
                          brand: "visa",
                          last4: "4242",
                          expMonth: "6",
                          expYear: "2030",
                      },
                      {
                          id: "pm_card",
                          type: "card",
                          brand: "mastercard",
                          last4: "4444",
                          expMonth: "6",
                          expYear: "2030",
                      },
                  ])
                : new Response(null, { status: 404 }),
        );
        mount(accountUser, "/app/settings?tab=billing");

        const wallet = (await screen.findByText("Stripe Link")).closest("li")!;
        expect(within(wallet).getByText(/^Added /)).toBeInTheDocument();
        expect(within(wallet).getByRole("button", { name: "Remove Stripe Link" })).toBeEnabled();
        expect(within(wallet).queryByText(/Expires|Mastercard/)).toBeNull();
        expect(screen.getByRole("button", { name: "Remove Amazon Pay" })).toBeEnabled();
        expect(screen.getByText("SEPA Direct Debit")).toBeInTheDocument();
        expect(screen.getByText("Future Wallet")).toBeInTheDocument();
        expect(screen.getByText("Google Pay · Visa •••• 4242")).toBeInTheDocument();
        expect(screen.getByText("Mastercard •••• 4444")).toBeInTheDocument();
    });

    it("navigates in rendered tab order with wraparound", async () => {
        mount();
        const browser = userEvent.setup();
        const tabs = await screen.findAllByRole("tab");
        await browser.click(tabs[0]);
        for (let i = 1; i <= tabs.length; i++) {
            await browser.keyboard("{ArrowRight}");
            expect(tabs[i % tabs.length]).toHaveFocus();
            expect(tabs[i % tabs.length]).toHaveAttribute("aria-selected", "true");
        }
        await browser.keyboard("{End}");
        expect(tabs.at(-1)).toHaveFocus();
        await browser.keyboard("{Home}");
        expect(tabs[0]).toHaveFocus();
        await browser.keyboard("{ArrowLeft}");
        expect(tabs.at(-1)).toHaveFocus();
    });

    it("validates and saves personal information, including clearing the phone number", async () => {
        const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
            const request = input as Request;
            if (request.url.endsWith("/users/user-1/edit")) {
                return new Response(
                    JSON.stringify({ ...accountUser, firstName: "Alex", phoneNumber: null }),
                    {
                        headers: { "Content-Type": "application/json" },
                    },
                );
            }
            return new Response("Not found", { status: 404 });
        });
        const store = mount();
        const browser = userEvent.setup();

        const firstName = await screen.findByRole("textbox", { name: "First name" });
        expect(firstName).toHaveValue("Sam");
        expect(screen.getByRole("textbox", { name: "Phone number" })).toHaveValue(
            "+48 512 345 678",
        );

        await browser.clear(firstName);
        await browser.click(screen.getByRole("button", { name: "Save changes" }));
        expect(await screen.findByText("First name is required.")).toBeInTheDocument();
        expect(fetch).not.toHaveBeenCalled();

        await browser.type(firstName, "Alex");
        await browser.clear(screen.getByRole("textbox", { name: "Phone number" }));
        await browser.click(screen.getByRole("button", { name: "Save changes" }));

        expect(await screen.findByRole("status")).toHaveTextContent("Changes saved.");
        const request = fetch.mock.calls[0][0] as Request;
        expect(request.method).toBe("PATCH");
        expect(request.url).toContain("/users/user-1/edit");
        await expect(request.json()).resolves.toEqual({
            firstName: "Alex",
            lastName: "Taylor",
            phoneNumber: null,
        });
        expect(store.getState().session.user?.firstName).toBe("Alex");
        expect(store.getState().session.user?.phoneNumber).toBeNull();
    });

    it("shows the email in a reusable alert after the reset request succeeds", async () => {
        const fetch = vi
            .spyOn(globalThis, "fetch")
            .mockImplementation(async (input) =>
                (input as Request).url.endsWith("/me/2fa")
                    ? Response.json({ enabled: false, remaining: 0 })
                    : new Response("Sent"),
            );
        mount();
        const browser = userEvent.setup();
        await browser.click(await screen.findByRole("tab", { name: "Password & authentication" }));
        await browser.click(await screen.findByRole("button", { name: "Send reset link" }));

        const alert = await screen.findByRole("alertdialog");
        expect(
            within(alert).getByText("A password reset link was sent to sam@example.com."),
        ).toBeInTheDocument();
        const request = fetch.mock.calls.find(([input]) =>
            (input as Request).url.endsWith("/users/change-password"),
        )![0] as Request;
        expect(request.method).toBe("POST");
        expect(request.url).toContain("/users/change-password");
        expect(await request.text()).toBe("");

        await browser.keyboard("{Escape}");
        await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
        expect(screen.getByRole("button", { name: "Send reset link" })).toHaveFocus();
    });

    it("shows a duplicate phone error beside the phone field", async () => {
        vi.spyOn(globalThis, "fetch").mockResolvedValue(
            new Response(JSON.stringify({ code: "PHONE_NUMBER_EXISTS" }), {
                status: 409,
                headers: { "Content-Type": "application/json" },
            }),
        );
        mount();
        const browser = userEvent.setup();
        const phone = await screen.findByRole("textbox", { name: "Phone number" });
        await browser.clear(phone);
        await browser.type(phone, "+48 513 345 678");
        await browser.click(screen.getByRole("button", { name: "Save changes" }));
        expect(await screen.findByText("This phone number is already in use.")).toBeInTheDocument();
        expect(phone).toHaveAttribute("aria-invalid", "true");
    });

    it("shows an error without claiming a link was sent when the request fails", async () => {
        vi.spyOn(globalThis, "fetch").mockImplementation(
            async () => new Response("Error", { status: 500 }),
        );
        mount();
        await userEvent.click(
            await screen.findByRole("tab", { name: "Password & authentication" }),
        );
        await userEvent.click(await screen.findByRole("button", { name: "Send reset link" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong");
        expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });
});

function deferredResponse() {
    let resolve!: (value: Response) => void;
    const promise = new Promise<Response>((done) => {
        resolve = done;
    });
    return { promise, resolve };
}
describe("settings reliability", () => {
    it("keeps drafts across tabs and same-user session updates, but resets for another account", async () => {
        const store = mount();
        const browser = userEvent.setup();
        const first = await screen.findByRole("textbox", { name: "First name" });
        await browser.clear(first);
        await browser.type(first, "Draft");
        await browser.click(screen.getByRole("tab", { name: "Appearance" }));
        act(() => {
            store.dispatch(
                sessionReceived({ ...accountUser, firstName: "Server", lastName: "Updated" }),
            );
        });
        await browser.click(screen.getByRole("tab", { name: "Public profile" }));
        expect(first).toHaveValue("Draft");
        expect(screen.getByRole("textbox", { name: "Last name" })).toHaveValue("Updated");
        act(() => {
            store.dispatch(sessionReceived({ ...accountUser, id: "another", firstName: "Other" }));
        });
        expect(screen.getByRole("textbox", { name: "First name" })).toHaveValue("Other");
    });
    it("disables editing during a delayed save and synchronizes the canonical response", async () => {
        const pending = deferredResponse();
        vi.spyOn(globalThis, "fetch").mockReturnValue(pending.promise);
        const store = mount();
        const browser = userEvent.setup();
        const first = await screen.findByRole("textbox", { name: "First name" });
        await browser.clear(first);
        await browser.type(first, "Alex");
        await browser.click(screen.getByRole("button", { name: "Save changes" }));
        await waitFor(() => expect(first).toBeDisabled());
        expect(screen.getByRole("textbox", { name: "Phone number" })).toBeDisabled();
        await act(async () =>
            pending.resolve(
                new Response(
                    JSON.stringify({
                        ...accountUser,
                        firstName: "Alex",
                        phoneNumber: "+48512345678",
                    }),
                ),
            ),
        );
        expect(await screen.findByRole("status")).toHaveTextContent("Changes saved.");
        expect(first).toBeEnabled();
        expect(store.getState().session.user?.firstName).toBe("Alex");
        await waitFor(() =>
            expect(authApi.endpoints.currentUser.select()(store.getState()).data?.firstName).toBe(
                "Alex",
            ),
        );
    });
    it.each(["logout", "switch", "same-account-login"])(
        "ignores late profile responses after %s",
        async (action) => {
            const pending = deferredResponse();
            vi.spyOn(globalThis, "fetch").mockReturnValue(pending.promise);
            const store = createAppStore();
            store.dispatch(sessionReceived(accountUser));
            const request = store.dispatch(
                profileApi.endpoints.updatePersonalInfo.initiate({
                    id: accountUser.id,
                    firstName: "Late",
                    lastName: "Taylor",
                    phoneNumber: null,
                }),
            );
            await waitFor(() => expect(globalThis.fetch).toHaveBeenCalled());
            store.dispatch(sessionEnded());
            if (action !== "logout")
                store.dispatch(
                    sessionReceived({
                        ...accountUser,
                        id: action === "switch" ? "other" : accountUser.id,
                    }),
                );
            pending.resolve(new Response(JSON.stringify({ ...accountUser, firstName: "Late" })));
            await request;
            expect(store.getState().session.user?.firstName).not.toBe("Late");
            expect(
                authApi.endpoints.currentUser.select()(store.getState()).data?.firstName,
            ).not.toBe("Late");
        },
    );
});

describe("two-factor settings", () => {
    const path = "/app/settings?tab=password";
    it("keeps the complete code when a required password is missing", async () => {
        const fetch = vi
            .spyOn(globalThis, "fetch")
            .mockImplementation(async () => Response.json({ enabled: true, remaining: 8 }));
        mount(accountUser, path);
        const browser = userEvent.setup();
        await browser.click(await screen.findByRole("button", { name: "Disable 2FA" }));
        const input = screen.getByLabelText("6-digit code from your app");
        expect(input).toHaveFocus();
        await browser.keyboard("123456");
        expect(input).toHaveValue("123456");
        expect(screen.getByLabelText("Current password")).toHaveFocus();
        expect(fetch).toHaveBeenCalledTimes(1);
    });

    it("confirms setup before enabling 2FA and keeps all secrets out of the store", async () => {
        let enabled = false;
        const secret = "ABCD2345EFGH2345IJKL2345MNOP2345";
        const codes = Array.from({ length: 10 }, (_, n) => "BACK-UPCO-DEXX-000" + n);
        vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
            const req = input as Request;
            if (req.url.endsWith("/setup")) {
                expect(await req.json()).toEqual({ password: "example-password", code: "" });
                return Response.json({
                    secret,
                    uri: "otpauth://totp/Jexis?secret=" + secret,
                    challengeId: "pending",
                });
            }
            if (req.url.endsWith("/confirm")) {
                expect(await req.json()).toEqual({ code: "012345", challengeId: "pending" });
                enabled = true;
                return Response.json({ codes });
            }
            return Response.json({ enabled, remaining: enabled ? 10 : 0 });
        });
        const store = mount(accountUser, path);
        const browser = userEvent.setup();
        await browser.click(await screen.findByRole("button", { name: "Enable 2FA" }));
        await browser.type(screen.getByLabelText("Current password"), "example-password");
        await browser.click(screen.getByRole("button", { name: "Continue" }));
        const manual = await screen.findByRole("button", { name: "Setup key" });
        expect(screen.getByLabelText("6-digit code from your app")).toHaveFocus();
        expect(screen.queryByRole("button", { name: "Verify" })).toBeNull();
        const qr = screen.getByRole("button", { name: "QR code" });
        expect(qr).toHaveAttribute("aria-pressed", "true");
        expect(screen.queryByText("Copy key")).toBeNull();
        await browser.click(manual);
        expect(manual).toHaveAttribute("aria-pressed", "true");
        expect(screen.getByText("ABCD 2345 EFGH 2345 IJKL 2345 MNOP 2345")).toBeVisible();
        await browser.click(screen.getByRole("button", { name: "Copy key" }));
        expect(await navigator.clipboard.readText()).toBe(secret);
        await browser.click(qr);
        expect(screen.queryByText("Copied")).toBeNull();
        expect(enabled).toBe(false);
        expect(JSON.stringify(store.getState())).not.toContain(secret);
        const otp = screen.getByLabelText("6-digit code from your app");
        await browser.click(otp);
        await browser.paste("012 345");
        expect(await screen.findByText(codes[9])).toBeInTheDocument();
        expect(JSON.stringify(store.getState())).not.toContain(codes[0]);
        const done = screen.getByRole("button", { name: "Done" });
        expect(done).toBeDisabled();
        await browser.click(screen.getByRole("checkbox"));
        await browser.click(done);
        expect(await screen.findByText("10 of 10 codes remaining")).toBeInTheDocument();
        expect(screen.queryByText(codes[9])).toBeNull();
    });

    it.each(["cancel", "password first", "code first"])(
        "only repeats the original request after verification (%s)",
        async (order) => {
            let attempts = 0;
            vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
                const req = input as Request;
                if (req.url.endsWith("/me/2fa"))
                    return Response.json({ enabled: true, remaining: 8 });
                if (req.url.endsWith("/step-up")) {
                    expect(await req.json()).toEqual({
                        password: "example-password",
                        code: "654321",
                        challengeId: "challenge",
                    });
                    return Response.json({ proof: "private-proof" });
                }
                expect(req.url).toMatch(/\/users\/change-password$/);
                attempts++;
                if (attempts === 1)
                    return Response.json(
                        {
                            code: "STEP_UP_REQUIRED",
                            challengeId: "challenge",
                            purpose: "CHANGE_PASSWORD",
                            passwordRequired: true,
                        },
                        { status: 403 },
                    );
                expect(req.headers.get("X-Jexis-Proof")).toBe("private-proof");
                return new Response("sent");
            });
            const store = mount(accountUser, path);
            const browser = userEvent.setup();
            await browser.click(await screen.findByRole("button", { name: "Send reset link" }));
            await screen.findByRole("dialog");
            expect(screen.getByLabelText("6-digit code from your app")).toHaveFocus();
            expect(screen.queryByRole("button", { name: "Verify" })).toBeNull();
            if (order === "cancel") {
                await browser.click(screen.getByRole("button", { name: "Cancel" }));
                expect(await screen.findByText("Verification cancelled.")).toBeInTheDocument();
                expect(attempts).toBe(1);
                return;
            }
            if (order === "code first") {
                await browser.paste("654321");
                expect(screen.getByLabelText("Current password")).toHaveFocus();
                await browser.keyboard("example-password");
                await browser.click(screen.getByRole("button", { name: "Continue" }));
            } else {
                await browser.type(screen.getByLabelText("Current password"), "example-password");
                await browser.type(screen.getByLabelText("6-digit code from your app"), "654321");
            }
            await screen.findByRole("alertdialog");
            expect(attempts).toBe(2);
            expect(JSON.stringify(store.getState())).not.toContain("private-proof");
        },
    );
});
