import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { MemoryRouter, useLocation } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import App from "@/app/App";
import { createAppStore } from "@/app/store";
import { sessionReceived } from "@/features/auth/model/sessionSlice";
import { sessionEnded } from "@/shared/api/sessionEvents";

const grants = ["admin.console.access", "admin.users.read"];
const person = {
    id: "80a6d378-92fc-4dc7-8a26-170c00c364e4",
    publicId: "sam-lee-481",
    firstName: "Sam",
    lastName: "Lee",
    email: "s***@example.org",
    phoneNumber: null,
    isActivated: true,
    isDeleted: false,
    createdAt: "2026-03-20T14:00:00",
    updatedAt: "2026-03-20T14:00:00",
    roles: ["USER"],
};
const actor = {
    ...person,
    id: "operator",
    firstName: "Robin",
    email: "staff@example.org",
    roles: ["ADMIN"],
};
const detail = "/admin/users/" + person.id;
const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function Location() {
    const { pathname, search } = useLocation();
    return <output data-testid="path">{pathname + search}</output>;
}
function mount(path: string, permissions: () => Response, resource?: (req: Request) => Response) {
    const store = createAppStore();
    store.dispatch(sessionReceived(actor));
    const requests: Request[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
        const req = input as Request;
        const url = new URL(req.url);
        if (url.pathname === "/api/admin/permissions") return permissions();
        requests.push(req);
        if (resource) return resource(req);
        if (url.pathname === "/api" + detail) return json(person);
        return json({
            items: [person],
            page: Number(url.searchParams.get("page")),
            pageSize: 20,
            pages: 2,
            total: 21,
        });
    });
    render(
        <Provider store={store}>
            <MemoryRouter initialEntries={[path]}>
                <Location />
                <App />
            </MemoryRouter>
        </Provider>,
    );
    return { store, requests };
}

describe("admin workspace", () => {
    it("clears the session and mounted records when the server revokes staff access", async () => {
        const connections: EventTarget[] = [];
        class Stream extends EventTarget {
            constructor() {
                super();
                connections.push(this);
            }
            close() {}
        }
        vi.stubGlobal("EventSource", Stream);
        try {
            const { store } = mount(detail, () => json(grants));
            await screen.findByRole("heading", { name: "Sam Lee" });
            expect(connections.length).toBeGreaterThan(0);
            act(() => {
                connections[connections.length - 1].dispatchEvent(new Event("revoked"));
            });
            await waitFor(() => expect(screen.getByTestId("path").textContent).toBe("/login"));
            expect(screen.queryByText("Sam Lee")).toBeNull();
            expect(store.getState().session.user).toBeNull();
            expect(
                Object.keys(store.getState().api.queries).some((key) =>
                    key.startsWith("adminPermissions"),
                ),
            ).toBe(false);
        } finally {
            vi.unstubAllGlobals();
        }
    });

    it("keeps the manager's own roles read only", async () => {
        const permissions = ["admin.console.access", "admin.staff.read", "admin.staff.manage"];
        mount(
            "/admin/staff/" + actor.id,
            () => json(permissions),
            (req) =>
                new URL(req.url).pathname.endsWith("/roles")
                    ? json({ ACCESS_MANAGER: permissions })
                    : json({
                          member: {
                              ...actor,
                              name: "Robin Lee",
                              roles: ["ACCESS_MANAGER"],
                              active: true,
                              enrolled: true,
                          },
                          revision: 0,
                          permissions,
                      }),
        );
        expect(await screen.findByRole("checkbox", { name: /Access manager/ })).toBeDisabled();
        expect(screen.queryByRole("button", { name: "Revoke staff access" })).toBeNull();
    });

    it("looks up an exact candidate, previews combined permissions and saves the staff revision", async () => {
        const browser = userEvent.setup();
        const permissions = [
            "admin.console.access",
            "admin.staff.read",
            "admin.staff.manage",
            "admin.staff.history.read",
        ];
        const { requests } = mount(
            "/admin",
            () => json(permissions),
            (req) => {
                const path = new URL(req.url).pathname;
                if (path.endsWith("/candidate"))
                    return json({
                        member: {
                            ...person,
                            name: "Sam Lee",
                            roles: [],
                            active: true,
                            enrolled: true,
                        },
                        revision: 0,
                        permissions: [],
                    });
                if (path.endsWith("/roles") && req.method === "GET")
                    return json({
                        SUPPORT: ["admin.console.access"],
                        FINANCE: ["admin.console.access", "admin.invoices.read"],
                    });
                if (req.method === "PUT") return new Response(null, { status: 200 });
                return json({ items: [], total: 0, pages: 0, page: 1, pageSize: 20 });
            },
        );
        await browser.click(await screen.findByRole("link", { name: "Add staff member" }));
        await browser.type(
            await screen.findByLabelText("Exact public ID of an existing user"),
            person.publicId,
        );
        await browser.click(screen.getByRole("button", { name: "Search" }));
        await browser.click(await screen.findByRole("checkbox", { name: /Support agent/ }));
        await browser.click(screen.getByRole("checkbox", { name: /Billing specialist/ }));
        expect(screen.getByText("View invoices")).toBeInTheDocument();
        expect(screen.getAllByText("Open administration")).toHaveLength(1);
        await browser.click(screen.getByRole("button", { name: "Review changes" }));
        expect(screen.getByRole("alertdialog")).toHaveTextContent("Sam Lee");
        await browser.selectOptions(screen.getByLabelText("Reason"), "ONBOARDING");
        await browser.click(screen.getByRole("button", { name: "Verify and save" }));
        await screen.findByRole("heading", { name: "Staff" });
        const update = requests.find((r) => r.method === "PUT")!;
        expect(new URL(update.url).pathname).toBe("/api/admin/staff/" + person.id + "/roles");
        expect(await update.json()).toEqual({
            revision: 0,
            roles: ["SUPPORT", "FINANCE"],
            reason: "ONBOARDING",
        });
        expect(
            requests.some((r) => r.url.includes(person.publicId) || r.url.includes("/admin/users")),
        ).toBe(false);
        expect(
            requests.find((r) => r.url.endsWith("/candidate"))?.headers.get("X-Jexis-Search"),
        ).toBe(person.publicId);
    });

    it("shows a read-only role matrix using the server catalog", async () => {
        const permissions = ["admin.console.access", "admin.staff.read", "admin.staff.manage"];
        mount(
            "/admin/staff/roles",
            () => json(permissions),
            () => json({ ACCESS_MANAGER: permissions, SUPPORT: ["admin.console.access"] }),
        );
        const row = await screen.findByRole("row", { name: /Manage staff access/ });
        expect(within(row).getAllByText("✓")).toHaveLength(1);
        expect(screen.queryByRole("checkbox")).toBeNull();
    });

    it("leaves support without directory links while the inbox is unavailable", async () => {
        const { requests } = mount("/admin", () => json(["admin.console.access"]));
        await screen.findByText("No tools are available for your role yet.");
        expect(screen.queryByRole("link", { name: "Users" })).toBeNull();
        expect(requests).toHaveLength(0);
    });

    it("limits the auditor to access history", async () => {
        const { requests } = mount(
            "/admin",
            () => json(["admin.console.access", "admin.staff.history.read"]),
            () => json({ items: [], total: 0, pages: 0, page: 1, pageSize: 20 }),
        );
        await screen.findByRole("heading", { name: "Access history" });
        expect(screen.queryByRole("link", { name: "Staff" })).toBeNull();
        expect(requests.map((r) => new URL(r.url).pathname)).toEqual(["/api/admin/staff/history"]);
    });

    it("compares periods by currency and validates dashboard date ranges", async () => {
        const browser = userEvent.setup();
        // jsdom has no layout. Give the responsive charts a measurable viewport.
        vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(500);
        vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(240);
        const period = {
            from: "2025-01-02",
            to: "2025-01-02",
            counts: {
                newCompanies: 1,
                activeCompanies: 2,
                failedPayments: 0,
                transactions: 4,
                declines: 1,
                refunds: 1,
                disputes: 0,
            },
            subscriptions: { active: 2, canceled: 0, pastDue: 0, payingCustomers: 1 },
            plans: { "Free (free)": 1, "Pro (pro)": 1 },
            mrr: { USD: 1500, EUR: 2000 },
            revenue: {},
            volume: { JPY: 500 },
        };
        const previous = {
            ...period,
            from: "2025-01-01",
            to: "2025-01-01",
            mrr: { USD: 1000 },
            revenue: { PLN: 2500 },
        };
        const withSeries = (p: typeof period | typeof previous) => ({
            ...p,
            series: [
                {
                    ...p,
                    activeCompanies: p.counts.activeCompanies,
                    transactions: p.counts.transactions,
                },
            ],
        });
        const { requests } = mount(
            "/admin",
            () => json([...grants, "admin.analytics.read"]),
            () =>
                json({
                    granularity: "DAY",
                    current: withSeries(period),
                    previous: withSeries(previous),
                }),
        );
        expect(await screen.findByText("Pro (pro)", {}, { timeout: 3000 })).toBeVisible();
        expect(screen.getByText(/USD\s*15.00/)).toBeVisible();
        expect(screen.getByText("+50%")).toBeVisible();
        for (const name of [
            "Revenue overview",
            "Active subscriptions by plan",
            "Customer growth",
            "Subscription health",
            "Transactions",
        ]) {
            expect(screen.getByRole("region", { name })).toBeVisible();
        }
        await waitFor(() => expect(screen.getAllByRole("application")).toHaveLength(5));
        const currency = screen.getByRole("combobox", { name: "Currency" });
        await browser.selectOptions(currency, "EUR");
        expect(screen.queryByText(/USD\s*15.00/)).toBeNull();
        expect(screen.getByText(/EUR\s*20.00/)).toBeVisible();
        await browser.selectOptions(currency, "PLN");
        expect(screen.getByText(/PLN\s*25.00/)).toBeVisible();
        await browser.selectOptions(currency, "JPY");
        expect(screen.getByText(/^JPY\s*500$/)).toBeVisible();
        const chart = within(screen.getByRole("region", { name: "Transactions" }));
        await browser.click(chart.getByRole("button", { name: "Count" }));
        expect(chart.getByRole("button", { name: "Count" })).toHaveAttribute(
            "aria-pressed",
            "true",
        );
        expect(chart.getByText("Total transactions")).toBeVisible();
        await browser.click(chart.getByRole("button", { name: "Volume" }));
        expect(chart.getByText("Transaction volume · JPY")).toBeVisible();
        expect(requests).toHaveLength(1);
        const from = screen.getByLabelText("From");
        const to = screen.getByLabelText("To");
        await browser.clear(from);
        await browser.type(from, "2025-01-02");
        await browser.clear(to);
        await browser.type(to, "2025-01-01");
        const apply = screen.getByRole("button", { name: "Apply dates" });
        expect(apply).toBeDisabled();
        await browser.clear(to);
        await browser.type(to, "2025-01-02");
        await browser.click(apply);
        await waitFor(() =>
            expect(requests.at(-1)?.url).toContain(
                "/admin/analytics?from=2025-01-02&to=2025-01-02",
            ),
        );
    });

    it("keeps empty intervals visible and compares chart points with the keyboard", async () => {
        vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(500);
        vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(240);
        const subscriptions = { active: 0, canceled: 0, pastDue: 0, payingCustomers: 0 };
        const period = (first: number, revenue: number) => {
            const point = (day: number, value: number) => {
                const date = "2025-01-0" + day;
                return {
                    from: date,
                    to: date,
                    activeCompanies: 0,
                    transactions: 0,
                    subscriptions,
                    mrr: {},
                    volume: {},
                    revenue: value ? { EUR: value } : {},
                };
            };
            const last = point(first + 1, revenue);
            return {
                ...last,
                from: point(first, 0).from,
                plans: {},
                series: [point(first, 0), last],
                counts: {
                    newCompanies: 0,
                    activeCompanies: 0,
                    failedPayments: 0,
                    transactions: 0,
                    declines: 0,
                    refunds: 0,
                    disputes: 0,
                },
            };
        };
        mount(
            "/admin/dashboard",
            () => json([...grants, "admin.analytics.read"]),
            () =>
                json({
                    current: period(3, 1200),
                    previous: period(1, 1000),
                    granularity: "DAY",
                }),
        );
        expect(await screen.findByText("No active subscriptions in either period.")).toBeVisible();
        const chart = within(screen.getByRole("region", { name: "Revenue overview" }));
        const surface = await chart.findByRole("application");
        act(() => surface.focus());
        await waitFor(() => expect(chart.getByRole("status")).toHaveTextContent("Jan 3, 2025"));
        expect(chart.getByRole("status")).toHaveTextContent("EUR 0.00");
        await userEvent.keyboard("{ArrowRight}");
        await waitFor(() => expect(chart.getByRole("status")).toHaveTextContent("Jan 4, 2025"));
        expect(chart.getByRole("status")).toHaveTextContent("Jan 2, 2025");
        expect(chart.getByRole("status")).toHaveTextContent("+20%");
        expect(chart.getByRole("status")).toHaveTextContent("EUR 12.00");
        expect(chart.getByRole("status")).toHaveTextContent("EUR 10.00");
    });

    it.each(["dashboard", "operations"])(
        "blocks restricted %s data before requesting it",
        async (page) => {
            const { requests } = mount("/admin/" + page, () => json(grants));
            expect(await screen.findByRole("alert")).toHaveTextContent("access");
            expect(requests).toHaveLength(0);
        },
    );

    it("links live alerts to job, queue and verified webhook details", async () => {
        const time = "2026-03-20T14:00:00Z";
        const { requests } = mount(
            detail,
            () => json([...grants, "admin.operations.read"]),
            (req) => {
                const path = new URL(req.url).pathname;
                if (path.endsWith("/operations"))
                    return json({
                        checkedAt: time,
                        alerts: ["BROKER", "WEBHOOK", "JOB"],
                        recentWebhookFailures: 1,
                        jobs: [
                            {
                                job: "InvitationExpiry.expireDue",
                                status: "FAILED",
                                failures: 1,
                                startedAt: time,
                                finishedAt: time,
                                lastFailureAt: time,
                                reason: "IllegalStateException",
                            },
                        ],
                        outbox: { pending: 3, retrying: 1, oldest: time },
                        queued: null,
                        deadLetters: null,
                    });
                if (path.endsWith("/webhook-failures"))
                    return json({
                        items: [
                            {
                                id: "1",
                                eventId: "evt_123",
                                eventType: "invoice.paid",
                                failedAt: time,
                                reason: "InvoiceNotFoundException",
                            },
                        ],
                        page: 1,
                        pages: 1,
                        total: 1,
                        pageSize: 20,
                    });
                return json(person);
            },
        );
        const alert = await screen.findByRole("link", { name: /Critical alerts/ });
        expect(requests.some((req) => req.url.includes("webhook-failures"))).toBe(false);
        await userEvent.click(alert);
        expect(await screen.findByRole("heading", { name: "Invitation expiry" })).toBeVisible();
        expect(screen.getAllByText("Unavailable")).toHaveLength(2);
        expect(screen.getByRole("alert")).toHaveTextContent("RabbitMQ");
        expect((await screen.findAllByText("evt_123")).length).toBeGreaterThan(0);
        expect(screen.getAllByText("InvoiceNotFoundException").length).toBeGreaterThan(0);
    });

    it("opens permitted admin links in the mobile sidebar and closes it on navigation", async ({
        onTestFinished,
    }) => {
        vi.stubGlobal("innerWidth", 390);
        onTestFinished(() => {
            vi.unstubAllGlobals();
        });
        const browser = userEvent.setup();
        mount(detail, () => json([...grants, "admin.wallets.read"]));
        await screen.findByRole("heading", { name: "Sam Lee" });
        const toggle = screen.getByRole("button", { name: "Toggle sidebar" });
        expect(toggle).toHaveAttribute("aria-expanded", "false");
        expect(screen.queryByRole("navigation", { name: "Administration" })).toBeNull();

        await browser.click(toggle);
        const drawer = within(screen.getByRole("dialog", { name: "Administration" }));
        expect(drawer.getByRole("button", { name: "Close sidebar" })).toHaveFocus();
        const profile = drawer.getByRole("button", { name: "Profile menu" });
        await browser.click(profile);
        expect(screen.getByRole("menuitem", { name: "Sign out" })).toBeVisible();
        await browser.keyboard("{Escape}");
        expect(screen.queryByRole("menu")).toBeNull();
        expect(profile).toHaveFocus();
        const nav = within(drawer.getByRole("navigation", { name: "Administration" }));
        expect(nav.getByRole("link", { name: "Wallets" })).toHaveAttribute(
            "href",
            "/admin/wallets",
        );
        expect(nav.queryByRole("link", { name: "Cards" })).toBeNull();
        expect(nav.queryByRole("link", { name: "Companies" })).toBeNull();
        expect(nav.getByRole("link", { name: "Return to app" })).toHaveAttribute("href", "/app");

        await browser.click(nav.getByRole("link", { name: "Users" }));
        await screen.findByRole("link", { name: /Sam Lee/ });
        expect(screen.queryByRole("dialog", { name: "Administration" })).toBeNull();
        expect(toggle).toHaveAttribute("aria-expanded", "false");
    });

    it("keeps the active admin link available when collapsing the desktop sidebar", async () => {
        mount(detail, () => json(grants));
        const nav = within(await screen.findByRole("navigation", { name: "Administration" }));
        const toggle = screen.getByRole("button", { name: "Toggle sidebar" });
        expect(toggle).toHaveAttribute("aria-expanded", "true");
        expect(nav.getByRole("link", { name: "Users" })).toHaveAttribute("aria-current", "page");
        await userEvent.click(toggle);
        expect(toggle).toHaveAttribute("aria-expanded", "false");
        expect(nav.getByRole("link", { name: "Users" })).toHaveAttribute("title", "Users");
        expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("changes the theme and opens settings from the collapsed profile menu", async () => {
        const browser = userEvent.setup();
        mount(detail, () => json(grants));
        await browser.click(await screen.findByRole("button", { name: "Toggle sidebar" }));
        const profile = screen.getByRole("button", { name: "Profile menu" });
        profile.focus();
        await browser.keyboard("{Enter}");
        const menu = within(screen.getByRole("menu", { name: "Profile menu" }));
        expect(menu.getByText("RL")).toBeVisible();
        expect(menu.getByText("Robin Lee")).toBeVisible();
        expect(menu.getByText(actor.email)).toBeVisible();
        expect(menu.getByText("Administrator")).toBeVisible();
        expect(menu.getByRole("menuitem", { name: "All accounts" })).toHaveAttribute(
            "href",
            "/app/accounts",
        );
        expect(screen.queryByRole("menuitemradio")).toBeNull();
        await browser.keyboard("{ArrowDown}{ArrowRight}");
        expect(screen.getByRole("menuitemradio", { name: "System" })).toBeChecked();
        await browser.click(screen.getByRole("menuitemradio", { name: "Dark" }));
        expect(document.documentElement).toHaveAttribute("data-theme", "dark");
        expect(localStorage.getItem("theme")).toBe("dark");
        await browser.click(profile);
        await browser.hover(screen.getByRole("menuitem", { name: "Theme" }));
        expect(await screen.findByRole("menuitemradio", { name: "Dark" })).toBeChecked();
        await browser.click(screen.getByRole("menuitem", { name: "User settings" }));
        expect(await screen.findByRole("link", { name: "Back" })).toHaveAttribute("href", detail);
    });

    it("keeps the profile menu open on sign-out failure and lets the admin retry", async () => {
        const browser = userEvent.setup();
        let attempts = 0;
        const { store } = mount(
            detail,
            () => json(grants),
            (request) => {
                if (!request.url.endsWith("/auth/logout")) return json(person);
                return ++attempts === 1 ? json({}, 503) : new Response(null, { status: 204 });
            },
        );
        await browser.click(await screen.findByRole("button", { name: "Profile menu" }));
        expect(attempts).toBe(0);
        await browser.click(screen.getByRole("menuitem", { name: "Sign out" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong");
        expect(store.getState().session.user).toEqual(actor);
        await browser.click(screen.getByRole("menuitem", { name: "Sign out" }));
        await waitFor(() => expect(screen.getByTestId("path").textContent).toBe("/login"));
        expect(store.getState().session.user).toBeNull();
    });

    it.each([
        { grants: [], label: "access" },
        { grants: ["admin.console.access"], label: "access" },
        { grants: { code: "ADMIN_2FA_SETUP_REQUIRED" }, label: "Set up two-factor" },
        { grants: { code: "ADMIN_2FA_LOGIN_REQUIRED" }, label: "Sign out and sign back in" },
    ])("blocks a direct user link for $grants", async ({ grants, label }) => {
        const { requests } = mount(detail, () => json(grants, Array.isArray(grants) ? 200 : 403));
        expect(await screen.findByRole("alert")).toHaveTextContent(label);
        expect(requests).toHaveLength(0);
        if (!Array.isArray(grants))
            expect(screen.getByRole("link", { name: "Two-factor authentication" })).toHaveAttribute(
                "href",
                "/app/settings?tab=password",
            );
    });
    it("requires a reason and fresh verification before refreshing access and action history", async () => {
        let suspended = false;
        const browser = userEvent.setup();
        const { requests, store } = mount(
            detail,
            () =>
                json([
                    ...grants,
                    "admin.users.suspend",
                    "admin.users.reactivate",
                    "admin.actions.read",
                ]),
            (req) => {
                if (req.url.endsWith("/me/2fa/step-up")) return json({ proof: "private-proof" });
                if (req.url.endsWith("/suspend")) {
                    if (req.headers.get("X-Jexis-Proof") !== "private-proof")
                        return json(
                            {
                                code: "STEP_UP_REQUIRED",
                                challengeId: "challenge",
                                purpose: "ADMIN_ACTION",
                                passwordRequired: true,
                            },
                            403,
                        );
                    suspended = true;
                    return new Response(null);
                }
                if (req.url.includes("/admin/actions/"))
                    return pageOf(
                        suspended
                            ? [
                                  {
                                      id: "event",
                                      action: "admin.users.suspend",
                                      actorId: actor.id,
                                      createdAt: person.createdAt,
                                      operatorReason: "SECURITY_INCIDENT",
                                      outcome: "SUCCESS",
                                  },
                              ]
                            : [],
                    );
                return json({ ...person, suspended });
            },
        );
        expect(await screen.findByText("No activity recorded yet.")).toBeVisible();
        expect(screen.queryByRole("button", { name: "Revoke all sessions" })).toBeNull();
        await browser.click(screen.getByRole("button", { name: "Suspend user" }));
        const dialog = within(screen.getByRole("alertdialog"));
        expect(dialog.getByText(/Sam Lee/)).toHaveTextContent(person.publicId);
        await browser.click(dialog.getByRole("button", { name: "Suspend user" }));
        expect(requests.filter((r) => r.method === "POST")).toHaveLength(0);
        await browser.selectOptions(dialog.getByRole("combobox"), "SECURITY_INCIDENT");
        await browser.click(dialog.getByRole("button", { name: "Suspend user" }));
        await screen.findByRole("dialog");
        expect(suspended).toBe(false);
        await browser.type(screen.getByLabelText("Current password"), "example-password");
        await browser.type(screen.getByLabelText("6-digit code from your app"), "654321");
        expect(await screen.findByRole("button", { name: "Reactivate user" })).toBeVisible();
        expect(await screen.findByText("Suspended")).toBeVisible();
        expect((await screen.findAllByText("Security incident")).length).toBeGreaterThan(0);
        const writes = requests.filter((r) => r.url.endsWith("/suspend"));
        expect(writes).toHaveLength(2);
        for (const req of writes) expect(await req.json()).toEqual({ reason: "SECURITY_INCIDENT" });
        expect(JSON.stringify(store.getState())).not.toContain("private-proof");
    });

    it("retries a permissions failure before requesting any customer data", async () => {
        let available = false;
        const { requests } = mount(detail, () => (available ? json(grants) : json({}, 503)));
        expect(await screen.findByRole("alert")).toHaveTextContent("verify");
        expect(requests).toHaveLength(0);
        available = true;
        await userEvent.click(screen.getByRole("button", { name: "Try again" }));
        expect(await screen.findByRole("heading", { name: "Sam Lee" })).toBeVisible();
        expect(requests).toHaveLength(1);
    });
    it("keeps private search, sorting, filters and page on return from details", async () => {
        const { requests, store } = mount("/admin", () => json(grants));
        await screen.findByText(person.publicId);
        await userEvent.type(screen.getByRole("searchbox"), "sam+1@example.org");
        await waitFor(() =>
            expect(requests.at(-1)?.headers.get("X-Jexis-Search")).toBe("sam%2B1%40example.org"),
        );
        await userEvent.selectOptions(
            screen.getByRole("combobox", { name: "Global role" }),
            "USER",
        );
        await userEvent.selectOptions(screen.getByRole("combobox", { name: "Activation" }), "true");
        await userEvent.click(screen.getByRole("button", { name: "Name" }));
        await screen.findByText(person.publicId);
        await userEvent.click(screen.getByRole("button", { name: "Next" }));
        const link = await screen.findByRole("link", { name: /Sam Lee/ });
        const query = new URL(requests.at(-1)!.url).searchParams;
        expect(Object.fromEntries(query)).toEqual({
            role: "USER",
            isActivated: "true",
            sortBy: "lastName",
            sortDirection: "asc",
            page: "2",
            pageSize: "20",
        });
        expect(screen.getByTestId("path").textContent).toBe("/admin/users");
        expect(JSON.stringify(store.getState())).not.toContain("sam+1");
        expect(JSON.stringify(store.getState())).not.toContain(person.email);
        await userEvent.click(link);
        expect(await screen.findByRole("heading", { name: "Sam Lee" })).toBeVisible();
        expect(screen.getByText(person.id)).toBeVisible();
        await userEvent.click(screen.getByRole("link", { name: "Back to users" }));
        await screen.findByText(person.publicId);
        expect(screen.getByRole("searchbox")).toHaveValue("sam+1@example.org");
        expect(new URL(requests.at(-1)!.url).searchParams.get("page")).toBe("2");
        expect(requests.every((req) => new URL(req.url).pathname.startsWith("/api/admin/"))).toBe(
            true,
        );
    });
    it("drops the directory on a forbidden read, then checks the next session independently", async () => {
        let allowed = true;
        const { store } = mount(
            "/admin",
            () => (allowed ? json(grants) : json([], 403)),
            (req) =>
                new URL(req.url).pathname.endsWith("/users")
                    ? json({ items: [person], page: 1, pageSize: 20, pages: 1, total: 1 })
                    : json({}, 403),
        );
        await userEvent.click(await screen.findByRole("link", { name: /Sam Lee/ }));
        expect(await screen.findByRole("alert")).toHaveTextContent("access");
        expect(screen.queryByText(person.email)).toBeNull();
        allowed = false;
        act(() => {
            store.dispatch(sessionReceived({ ...actor, id: "other" }));
        });
        await screen.findByRole("alert");
        expect(screen.queryByText(person.publicId)).toBeNull();
    });
    it("clears an open record on logout and user switching", async () => {
        let allowed = true;
        const { store } = mount(detail, () => (allowed ? json(grants) : json([], 403)));
        await screen.findByText(person.id);
        allowed = false;
        act(() => {
            store.dispatch(sessionReceived({ ...actor, id: "new-session" }));
        });
        expect(screen.queryByText(person.id)).toBeNull();
        await screen.findByRole("alert");
        act(() => {
            store.dispatch(sessionEnded());
        });
        await waitFor(() => expect(screen.getByTestId("path").textContent).toBe("/login"));
        expect(JSON.stringify(store.getState().api.queries)).not.toContain("adminPermissions");
    });
    it("shows filtered empty and retry states", async () => {
        let available = false;
        mount(
            "/admin/users",
            () => json(grants),
            () =>
                available
                    ? json({ items: [], total: 0, pages: 0, page: 1, pageSize: 20 })
                    : json({}, 500),
        );
        await screen.findByRole("alert");
        available = true;
        await userEvent.click(screen.getByRole("button", { name: "Try again" }));
        await screen.findByText("No users yet.");
        await userEvent.type(screen.getByRole("searchbox"), "unknown");
        await screen.findByText("No results match these filters.");
    });
});

const company = {
    id: "8d5157fe-c7f3-4f20-aab7-dd12ac501042",
    firstName: "North",
    lastName: "Wind",
    owner: person,
    connectAccountId: "acct_example",
    country: "PL",
    createdAt: person.createdAt,
    isDeleted: false,
};
const companyDetail = "/admin/companies/" + company.id;
const companyGrants = [
    ...grants,
    "admin.companies.read",
    "admin.members.read",
    "admin.subscriptions.read",
    "admin.invoices.read",
    "admin.companies.history.read",
];
const pageOf = (items: unknown[]) =>
    json({ items, page: 1, pages: 1, total: items.length, pageSize: 20 });
function companyResponse(request: Request) {
    const url = new URL(request.url);
    const section = url.pathname.split("/").at(-1);
    switch (section) {
        case company.id:
            return json(company);
        case person.id:
            return json(person);
        case "accounts":
            return pageOf([company]);
        case "onboarding":
            return json({ status: "ACTION_REQUIRED", externalAccountRequired: true });
        case "limits":
            return json([
                {
                    resource: "CARDS",
                    source: "PLAN",
                    decision: { used: 1, limit: 4, remaining: 3, allowed: true },
                },
                {
                    resource: "MEMBERS",
                    source: "SUBSCRIPTION",
                    decision: {
                        used: 2,
                        limit: 2,
                        remaining: 0,
                        allowed: false,
                        reason: "LIMIT_EXCEEDED",
                    },
                },
            ]);
        case "members":
            return pageOf([
                {
                    id: "membership-123",
                    user: person,
                    account: company,
                    role: "OWNER",
                    effectiveDisplayName: "Sam Lee",
                },
            ]);
        case "invitations":
            return pageOf([
                {
                    id: "invite-123",
                    invitedBy: person.id,
                    email: "i***@example.org",
                    role: "MEMBER",
                    status: "PENDING",
                    capacityNotifiedAt: person.createdAt,
                    createdAt: person.createdAt,
                    expiresAt: person.createdAt,
                },
            ]);
        case "activity":
            return pageOf([
                {
                    id: "event-1",
                    actorType: "USER",
                    actorId: person.id,
                    action: "ACCOUNT_CREATED",
                    resourceType: "ACCOUNT",
                    resourceId: company.id,
                    createdAt: person.createdAt,
                },
            ]);
        case "subscriptions":
            return pageOf([
                {
                    id: "sub-1",
                    billingUserId: person.id,
                    plan: "Basic",
                    eligible: true,
                    status: "ACTIVE",
                    periodStart: person.createdAt,
                    scheduledPlan: "Pro",
                    amount: 1100,
                    currency: "usd",
                    interval: "month",
                    intervalCount: 1,
                },
            ]);
        case "invoices":
            return pageOf([
                {
                    id: "invoice-1",
                    number: "2026-123",
                    status: "PAID",
                    createdAt: person.createdAt,
                    currency: "usd",
                    paid: 1100,
                    subscriptionId: "sub-1",
                },
            ]);
        default:
            return json({}, 404);
    }
}

describe("admin company investigations", () => {
    it("scopes member reads by separate company and user IDs and links both ways", async () => {
        const { requests } = mount(detail, () => json(companyGrants), companyResponse);
        await userEvent.click(await screen.findByRole("link", { name: "North Wind" }));
        expect(
            new URL(requests.find((r) => r.url.includes("/members?"))!.url).searchParams.get(
                "userId",
            ),
        ).toBe(person.id);
        expect(await screen.findByText("Action required")).toBeVisible();
        expect(await screen.findByText("Subscription override")).toBeVisible();
        expect(screen.getByText("Limit reached. Additions are blocked.")).toBeVisible();
        await userEvent.click(screen.getByRole("link", { name: "Members" }));
        expect(await screen.findByText("membership-123")).toBeVisible();
        expect(new URL(requests.at(-1)!.url).searchParams.get("accountId")).toBe(company.id);
        expect(screen.getByRole("link", { name: "Sam Lee" })).toHaveAttribute("href", detail);
        await userEvent.click(screen.getByRole("link", { name: "Invitations" }));
        expect(await screen.findByText(/Join attempt blocked/)).toBeVisible();
        expect(screen.getByText("Limit reached. Additions are blocked.")).toBeVisible();
    });
    it("preserves private company filters and loads only the selected company's tabs", async () => {
        const { requests, store } = mount(
            "/admin/companies",
            () => json(companyGrants),
            companyResponse,
        );
        await userEvent.type(await screen.findByRole("searchbox"), "private@example.org");
        await waitFor(() =>
            expect(requests.at(-1)?.headers.get("X-Jexis-Search")).toBe("private%40example.org"),
        );
        await userEvent.click(await screen.findByRole("link", { name: "North Wind" }));
        expect(await screen.findByText("External bank account required")).toBeVisible();
        expect(requests.some((r) => r.url.includes("/activity"))).toBe(false);
        for (const [tab, value] of [
            ["Subscriptions", "Next plan · Pro"],
            ["Invoices", "2026-123"],
            ["Activity", "Created company"],
        ]) {
            await userEvent.click(screen.getByRole("link", { name: tab }));
            expect(await screen.findByText(value)).toBeVisible();
            if (tab === "Subscriptions")
                expect(screen.getByText("Eligible for limits")).toBeVisible();
            expect(new URL(requests.at(-1)!.url).pathname).toBe(
                "/api/admin/accounts/" + company.id + "/" + tab.toLowerCase(),
            );
        }
        await userEvent.click(screen.getByRole("link", { name: "Back to companies" }));
        expect(await screen.findByRole("searchbox")).toHaveValue("private@example.org");
        expect(JSON.stringify(store.getState())).not.toContain("private@example.org");
        expect(requests.every((r) => !r.url.includes("private"))).toBe(true);
    });
    it("does not fetch company history without the dedicated permission", async () => {
        const { requests } = mount(
            companyDetail + "/activity",
            () => json([...grants, "admin.companies.read"]),
            companyResponse,
        );
        expect(await screen.findByRole("alert")).toHaveTextContent("access");
        expect(screen.queryByRole("link", { name: "Activity" })).toBeNull();
        expect(requests).toHaveLength(1);
    });
    it("rejects direct company links without company access", async () => {
        const { requests } = mount(companyDetail, () => json(grants), companyResponse);
        expect(await screen.findByRole("alert")).toHaveTextContent("access");
        expect(requests).toHaveLength(0);
    });
});

describe("global admin search", () => {
    it("keeps the query private and opens the exact company record", async () => {
        const { requests, store } = mount(
            companyDetail,
            () => json(companyGrants),
            (request) =>
                new URL(request.url).pathname.endsWith("/search")
                    ? json([
                          {
                              type: "INVITATION",
                              id: "invite-123",
                              accountId: company.id,
                              email: "i***@example.org",
                          },
                      ])
                    : companyResponse(request),
        );
        await screen.findByText("Action required");
        await userEvent.keyboard("{Control>}k{/Control}");
        const field = await screen.findByRole("searchbox", { name: "Global search" });
        expect(field).toHaveFocus();
        await userEvent.type(field, "invite+test@example.org");
        await userEvent.click(await screen.findByRole("link", { name: /i\*\*\*@example.org/ }));
        expect(await screen.findByText(/Join attempt blocked/)).toBeVisible();
        const lookup = requests.find((r) => r.url.endsWith("/admin/search"));
        expect(lookup?.headers.get("X-Jexis-Search")).toBe("invite%2Btest%40example.org");
        expect(JSON.stringify(store.getState())).not.toContain("invite+test");
        expect(requests.every((r) => !r.url.includes("invite%2Btest"))).toBe(true);
        const exact = new URL(requests.find((r) => r.url.includes("/invitations?"))!.url);
        expect(exact.pathname).toBe("/api/admin/accounts/" + company.id + "/invitations");
        expect(exact.searchParams.get("recordId")).toBe("invite-123");
        await userEvent.click(screen.getByRole("link", { name: "Show all records" }));
        expect(await screen.findByRole("searchbox")).toBeVisible();
        expect(screen.getByTestId("path").textContent).toBe(companyDetail + "/invitations");
    });
});

it("restores a company deep link after signing back in", async () => {
    const path = companyDetail + "/activity";
    const { store } = mount(path, () => json(companyGrants), companyResponse);
    await screen.findByText("Created company");
    act(() => {
        store.dispatch(sessionEnded());
    });
    await screen.findByRole("heading", { name: "Welcome back" });
    act(() => {
        store.dispatch(sessionReceived(actor));
    });
    expect(await screen.findByText("Created company")).toBeVisible();
    expect(screen.getByTestId("path").textContent).toBe(path);
});

describe("financial investigation", () => {
    const financeGrants = [
        ...companyGrants,
        "admin.wallets.read",
        "admin.cards.read",
        "admin.cardholders.read",
        "admin.external-accounts.read",
        "admin.transactions.read",
        "admin.authorizations.read",
        "admin.disputes.read",
        "admin.transfers.read",
        "admin.financial-activity.read",
        "admin.action-required.read",
        "admin.reconciliation.read",
    ];
    const wallet = {
        id: "f4f860c3-af6b-47b4-9afb-5558c5a0bcf4",
        account: company,
        name: "Expenses",
        currency: "usd",
        availableBalance: 700,
        createdAt: person.createdAt,
    };
    it("shows a masked freeze confirmation and reports uncertain provider outcomes", async () => {
        const card = {
            id: "card-id",
            status: "active",
            treasuryAccount: wallet,
            brand: "Visa",
            last4: "4242",
        };
        const { requests } = mount(
            "/admin/cards/" + card.id,
            () => json([...grants, "admin.cards.read", "admin.cards.freeze"]),
            (req) =>
                req.method === "POST"
                    ? json({ code: "CARD_FREEZE_UNCERTAIN" }, 502)
                    : pageOf([card]),
        );
        await userEvent.click(await screen.findByRole("button", { name: "Freeze card" }));
        const dialog = within(screen.getByRole("alertdialog"));
        expect(dialog.getByText(/•• 4242/)).toHaveTextContent(company.id);
        await userEvent.selectOptions(dialog.getByRole("combobox"), "CUSTOMER_REQUEST");
        await userEvent.click(dialog.getByRole("button", { name: "Freeze card" }));
        expect(await screen.findByText(/Freeze unconfirmed/)).toBeInTheDocument();
        expect(requests.find((r) => r.method === "POST")?.url).toContain(
            "/admin/accounts/" + company.id + "/cards/card-id/freeze",
        );
    });

    const auth = {
        id: "auth-id",
        wallet,
        approved: false,
        amount: 900,
        currency: "usd",
        status: "CLOSED",
        merchantName: "Cafe Coast",
        declineReason: "insufficient_funds",
        createdAt: person.createdAt,
    };
    const purchase = {
        id: "purchase",
        wallet,
        authorizationId: "approved-id",
        merchantName: "Market Square",
        amount: -900,
        currency: "usd",
        merchantAmount: -850,
        merchantCurrency: "eur",
        status: "COMPLETED",
        type: "CARD_TRANSACTION",
        createdAt: person.createdAt,
    };
    const command = {
        id: "command",
        accountId: company.id,
        commandId: "command",
        status: "UNCONFIRMED",
        reconcile: true,
        amount: 200,
        currency: "usd",
        type: "OUTBOUND_TRANSFER",
        createdAt: person.createdAt,
        cutoffAt: "2026-03-21T13:00:00Z",
    };
    function respond(req: Request) {
        const url = new URL(req.url);
        switch (url.pathname.split("/").at(-1)) {
            case "wallets":
                return pageOf([wallet]);
            case "authorizations":
                return pageOf([auth]);
            case "transactions":
                return pageOf([purchase]);
            case "transfers":
                return pageOf([command]);
            case "action-required":
            case "reconciliation":
                return pageOf([
                    {
                        ...command,
                        issue: "RECONCILE_TRANSFER",
                        ownerId: person.id,
                        source: "transfers",
                    },
                ]);
            case "financial-activity":
                return pageOf(
                    url.searchParams.get("authorizationId") === "approved-id"
                        ? [
                              {
                                  id: "event",
                                  accountId: company.id,
                                  recordId: "refund",
                                  source: "transactions",
                                  event: "CARD_REFUND",
                                  createdAt: person.createdAt,
                                  amount: 100,
                                  currency: "usd",
                              },
                          ]
                        : [],
                );
            default:
                return companyResponse(req);
        }
    }

    it.each([
        "wallets",
        "cards",
        "card-holders",
        "external-accounts",
        "transactions",
        "authorizations",
        "disputes",
        "transfers",
        "action-required",
        "financial-activity",
        "reconciliation",
    ])("denies direct %s reads without the matching permission", async (section) => {
        const { requests } = mount("/admin/" + section, () => json(grants));
        expect(await screen.findByRole("alert")).toHaveTextContent("access");
        expect(requests).toHaveLength(0);
    });

    it("follows a company wallet into scoped authorizations and a decline", async () => {
        const { requests, store } = mount(
            companyDetail + "/finance",
            () => json(financeGrants),
            respond,
        );
        await screen.findByRole("navigation", { name: "Finance" });
        await userEvent.click(
            (await screen.findAllByRole("link", { name: "Wallets" })).find((link) =>
                link.getAttribute("href")?.includes("accountId"),
            )!,
        );
        await userEvent.click(await screen.findByRole("link", { name: "Expenses" }));
        expect(await screen.findByText(/USD\s*7.00/)).toBeVisible();
        const link = screen
            .getAllByRole("link", { name: "Authorizations" })
            .find((link) => link.getAttribute("href")?.includes("walletId"))!;
        await userEvent.click(link);
        await screen.findByText("Cafe Coast");
        await userEvent.selectOptions(screen.getByRole("combobox", { name: "Approval" }), "false");
        await userEvent.type(screen.getByRole("searchbox"), "private merchant");
        await waitFor(() =>
            expect(requests.at(-1)?.headers.get("X-Jexis-Search")).toBe("private%20merchant"),
        );
        const list = new URL(requests.at(-1)!.url);
        expect(list.searchParams.get("page")).toBe("1");
        expect(list.searchParams.get("approved")).toBe("false");
        expect(list.searchParams.get("walletId")).toBe(wallet.id);
        expect(list.searchParams.get("accountId")).toBe(company.id);
        expect(JSON.stringify(store.getState())).not.toContain("private merchant");
        await userEvent.click(await screen.findByRole("link", { name: "Cafe Coast" }));
        expect(await screen.findByText("Decline reason")).toBeVisible();
        expect(screen.getByText("Insufficient funds")).toBeVisible();
        expect(requests.every((req) => req.method === "GET" && !req.url.includes("private"))).toBe(
            true,
        );
    });

    it("links refunds through the purchase authorization and shows both currencies", async () => {
        const { requests } = mount(
            "/admin/transactions/purchase",
            () => json(financeGrants),
            respond,
        );
        expect(await screen.findByRole("link", { name: "Card refund" })).toHaveAttribute(
            "href",
            "/admin/transactions/refund?accountId=" + company.id,
        );
        expect(screen.getByText(/EUR\s*8.50/)).toBeVisible();
        expect(screen.getByText(/USD\s*9.00/)).toBeVisible();
        expect(new URL(requests.at(-1)!.url).searchParams.get("authorizationId")).toBe(
            "approved-id",
        );
    });

    it("opens a stale withdrawal from the queue without a retry operation", async () => {
        const { requests } = mount("/admin/action-required", () => json(financeGrants), respond);
        await userEvent.click(await screen.findByRole("link", { name: "Unresolved withdrawal" }));
        expect(await screen.findByText(/23-hour window/)).toBeVisible();
        expect(screen.getByText("Reconciliation required from")).toBeVisible();
        expect(screen.queryByRole("button", { name: /retry|withdraw|submit/i })).toBeNull();
        await waitFor(() =>
            expect(
                requests.some(
                    (req) => new URL(req.url).searchParams.get("commandId") === "command",
                ),
            ).toBe(true),
        );
        expect(requests.every((req) => req.method === "GET")).toBe(true);
    });

    it("filters reconciliation in Polish and links to the scoped source", async () => {
        const { requests } = mount("/admin/reconciliation", () => json(financeGrants), respond);
        const language = await screen.findByRole("combobox", { name: "Language" });
        await userEvent.selectOptions(language, "pl");
        try {
            await userEvent.selectOptions(
                screen.getByRole("combobox", { name: "Powód weryfikacji" }),
                "RECONCILE_TRANSFER",
            );
            expect(
                await screen.findByRole("link", { name: "Niewyjaśniona wypłata" }),
            ).toHaveAttribute("href", "/admin/transfers/command?accountId=" + company.id);
            expect(screen.getByText(/Minęły 23 godziny/)).toBeVisible();
            expect(new URL(requests.at(-1)!.url).searchParams.get("issue")).toBe(
                "RECONCILE_TRANSFER",
            );
        } finally {
            await userEvent.selectOptions(language, "en");
        }
    });

    it("restores only known financial scope after reauthentication", async () => {
        const path = "/admin/wallets/" + wallet.id + "?accountId=" + company.id;
        const { store } = mount(path + "&search=private", () => json(financeGrants), respond);
        await screen.findByText("Expenses");
        act(() => {
            store.dispatch(sessionEnded());
        });
        await screen.findByRole("heading", { name: "Welcome back" });
        act(() => {
            store.dispatch(sessionReceived(actor));
        });
        await screen.findByText("Expenses");
        expect(screen.getByTestId("path").textContent).toBe(path);
    });
});

describe("product management", () => {
    it("combines status and search filters without exposing write actions", async () => {
        const browser = userEvent.setup();
        const { requests } = mount(
            "/admin/plans",
            () => json([...grants, "admin.plans.read"]),
            () =>
                json([
                    { id: "free", code: "free", name: "Free", status: "PUBLISHED" },
                    { id: "team", code: "team", name: "Growth", status: "DRAFT" },
                ]),
        );
        await screen.findByRole("link", { name: /Growth/ });
        expect(screen.queryByRole("button", { name: "Create plan" })).toBeNull();
        await browser.click(screen.getByRole("button", { name: /^Draft/ }));
        expect(screen.queryByRole("link", { name: /Free/ })).toBeNull();
        const search = screen.getByRole("searchbox", { name: "Search plans" });
        await browser.type(search, "TEAM");
        expect(screen.getByRole("link", { name: /Growth/ })).toBeVisible();
        await browser.type(search, "s");
        await browser.click(screen.getByRole("button", { name: "Clear filters" }));
        expect(screen.getByRole("link", { name: /Free/ })).toBeVisible();
        expect(search).toHaveValue("");
        expect(requests).toHaveLength(1);
    });

    it("opens one entitlement editor, restores a canceled review and confirms the update", async () => {
        const browser = userEvent.setup();
        const cards = { id: "cards", key: "max_cards", type: "limit", description: "Cards" };
        const { requests } = mount(
            "/admin/entitlements",
            () => json([...grants, "admin.entitlements.read", "admin.entitlements.write"]),
            () => json([cards, { id: "export", key: "data_export", type: "feature" }]),
        );
        const create = await screen.findByRole("button", { name: "Create entitlement" });
        expect(screen.queryByRole("dialog")).toBeNull();
        await browser.click(create);
        expect(screen.getByLabelText("Key")).toHaveValue("");
        expect(screen.queryByRole("button", { name: "Delete definition" })).toBeNull();
        await browser.keyboard("{Escape}");
        await browser.selectOptions(screen.getByRole("combobox", { name: "Category" }), "limit");
        expect(screen.queryByText("data_export")).toBeNull();
        await browser.click(screen.getByRole("button", { name: /Edit entitlement · max_cards/ }));
        expect(screen.getByLabelText("Key")).toHaveAttribute("readonly");
        await browser.type(screen.getByLabelText("Description"), " per company");
        expect(screen.getByLabelText("Show on plan cards")).toBeChecked();
        await browser.clear(screen.getByLabelText("Display order"));
        await browser.type(screen.getByLabelText("Display order"), "5");
        await browser.click(screen.getByLabelText("Show on plan cards"));
        await browser.click(screen.getByRole("button", { name: "Review changes" }));
        expect(screen.queryByRole("dialog")).toBeNull();
        await browser.click(
            within(screen.getByRole("alertdialog")).getByRole("button", { name: "Cancel" }),
        );
        expect(screen.getByLabelText("Description")).toHaveValue("Cards per company");
        expect(requests.every((req) => req.method === "GET")).toBe(true);
        await browser.click(screen.getByRole("button", { name: "Review changes" }));
        const review = within(screen.getByRole("alertdialog"));
        await browser.selectOptions(review.getByRole("combobox"), "CATALOG_UPDATE");
        await browser.click(review.getByRole("button", { name: "Edit entitlement" }));
        await screen.findByRole("button", { name: "Create entitlement" });
        const update = requests.find((req) => req.method === "PUT")!;
        expect(update.url).toContain("/admin/entitlements/cards?reason=CATALOG_UPDATE");
        expect(await update.json()).toEqual({
            key: "max_cards",
            type: "limit",
            description: "Cards per company",
            showInCatalog: false,
            displayOrder: 5,
        });
    });

    it("lets read-only admins search entitlements and inspect history independently", async () => {
        const browser = userEvent.setup();
        const { requests } = mount(
            "/admin/entitlements",
            () => json([...grants, "admin.entitlements.read", "admin.actions.read"]),
            (req) =>
                req.url.includes("/actions/")
                    ? json({ items: [], total: 0, page: 1, pages: 0, pageSize: 20 })
                    : json([
                          {
                              id: "cards",
                              key: "max_cards",
                              type: "limit",
                              description: "Payment cards",
                          },
                          { id: "wallets", key: "max_wallets", type: "limit" },
                      ]),
        );
        await browser.type(
            await screen.findByRole("searchbox", { name: "Search entitlements" }),
            "payment",
        );
        expect(screen.queryByText("max_wallets")).toBeNull();
        expect(
            screen.queryByRole("button", { name: /Create entitlement|Edit entitlement/ }),
        ).toBeNull();
        const history = screen.getByRole("button", {
            name: /Administrative action history · max_cards/,
        });
        await browser.click(history);
        await screen.findByRole("heading", { name: "Administrative action history" });
        expect(requests.at(-1)?.url).toContain("/admin/actions/cards?");
        await browser.click(history);
        expect(history).toHaveAttribute("aria-expanded", "false");
    });

    it("confirms a draft before creation and keeps the code stable when editing", async () => {
        const browser = userEvent.setup();
        const plan = {
            id: "new-id",
            name: "Growth",
            code: "growth",
            description: "Team plan",
            status: "DRAFT",
        };
        let created = false;
        const { requests } = mount(
            "/admin/plans",
            () => json([...grants, "admin.plans.read", "admin.plans.write"]),
            (req) => {
                if (req.method === "POST") {
                    created = true;
                    return json(plan);
                }
                if (req.url.endsWith("/prices")) return json([]);
                return json(created ? [plan] : []);
            },
        );
        await browser.click(await screen.findByRole("button", { name: "Create plan" }));
        await browser.type(await screen.findByLabelText("Plan name"), plan.name);
        await browser.type(screen.getByLabelText("Plan code"), plan.code);
        await browser.type(screen.getByLabelText("Description"), plan.description);
        await browser.click(screen.getByRole("button", { name: "Review changes" }));
        const dialog = within(screen.getByRole("alertdialog"));
        expect(dialog.getByText(/Create a draft plan/)).toBeVisible();
        await browser.selectOptions(dialog.getByRole("combobox"), "CATALOG_UPDATE");
        await browser.click(dialog.getByRole("button", { name: "Create plan" }));
        await browser.click(await screen.findByRole("link", { name: /Growth/ }));
        await browser.click(await screen.findByRole("button", { name: "Edit plan" }));
        expect(await screen.findByLabelText("Plan code")).toHaveAttribute("readonly");
        expect(requests.filter((r) => r.method === "POST")).toHaveLength(1);
        expect(await requests.find((r) => r.method === "POST")!.json()).toEqual({
            name: "Growth",
            code: "growth",
            description: "Team plan",
        });
    });
    it("formats a recurring price for review in Polish", async () => {
        const browser = userEvent.setup();
        mount(
            "/admin/plans/basic",
            () => json([...grants, "admin.plans.read", "admin.plans.write"]),
            (req) =>
                json(
                    req.url.endsWith("/prices")
                        ? []
                        : [{ id: "basic", name: "Basic", code: "basic", status: "DRAFT" }],
                ),
        );
        const language = await screen.findByRole("combobox", { name: "Language" });
        await browser.selectOptions(language, "pl");
        try {
            await browser.click(await screen.findByRole("button", { name: "Dodaj cenę" }));
            const amount = await screen.findByLabelText(/Kwota w/);
            await browser.type(amount, "1381");
            await browser.click(screen.getByRole("button", { name: "Sprawdź zmiany" }));
            const dialog = within(screen.getByRole("alertdialog"));
            expect(dialog.getByText(/13,81.*USD.*miesiąc/)).toBeVisible();
            await browser.keyboard("{Escape}");
        } finally {
            await browser.selectOptions(language, "en");
        }
    });
    it("previews explicit removals, preserves unrelated assignments and gates writes", async () => {
        const browser = userEvent.setup();
        const cards = { id: "cards", key: "max_cards", type: "limit" };
        const wallets = { id: "wallets", key: "max_wallets", type: "limit" };
        const { requests } = mount(
            "/admin/plans/basic",
            () =>
                json([
                    ...grants,
                    "admin.plans.read",
                    "admin.entitlements.read",
                    "admin.entitlements.write",
                ]),
            (req) => {
                const path = new URL(req.url).pathname;
                if (path === "/api/admin/plans")
                    return json([{ id: "basic", name: "Basic", code: "basic", status: "DRAFT" }]);
                if (path === "/api/admin/entitlements") return json([cards, wallets]);
                if (path.endsWith("/prices")) return json([]);
                return json([
                    { entitlement: cards, value: "4" },
                    { entitlement: wallets, value: "2" },
                ]);
            },
        );
        const field = await screen.findByLabelText("max_cards");
        expect(screen.queryByRole("button", { name: "Add price" })).toBeNull();
        await browser.clear(field);
        await browser.type(field, "-1");
        const save = screen.getByRole("button", { name: "Save assignments" });
        expect(save).toBeDisabled();
        await browser.clear(field);
        await browser.click(save);
        const dialog = within(screen.getByRole("alertdialog"));
        expect(dialog.getByText(/4 → Remove/)).toBeVisible();
        expect(requests.some((r) => r.method === "PATCH")).toBe(false);
        await browser.selectOptions(dialog.getByRole("combobox"), "CATALOG_UPDATE");
        await browser.click(dialog.getByRole("button", { name: "Save assignments" }));
        await waitFor(() => expect(requests.some((r) => r.method === "PATCH")).toBe(true));
        const request = requests.find((r) => r.method === "PATCH")!;
        expect(request.url).toContain("/admin/plans/basic/entitlements?reason=CATALOG_UPDATE");
        expect(await request.json()).toEqual({
            expected: { cards: "4", wallets: "2" },
            changes: { cards: null },
        });
    });
});

describe("billing investigation", () => {
    const subscription = {
        id: "sub-1",
        accountId: "account-1",
        company: "North Wind",
        billingUserId: "owner",
        plan: "Pro",
        planId: "pro",
        priceId: "monthly",
        amount: 1500,
        currency: "usd",
        cadence: "month",
        intervalCount: 1,
        status: "ACTIVE",
        periodStart: "2026-01-01T00:00:00",
        periodEnd: "2099-01-01T00:00:00",
        stripeSubscriptionId: "sub_pro",
        stripeScheduleId: null,
        updatedAt: "2026-01-01T00:00:00",
    };
    const invoice = {
        id: "inv-1",
        accountId: "account-1",
        company: "North Wind",
        subscriptionId: "sub-1",
        subscriptionStatus: "PAST_DUE",
        invoiceNumber: "INV-404",
        status: "OPEN",
        remaining: 1200,
        currency: "usd",
        due: 1500,
        paid: 300,
        latestOpen: true,
        createdAt: "2026-03-20T14:00:00",
        paymentFailedAt: "2026-03-21T14:00:00Z",
    };
    const directory = (item: unknown) =>
        json({ items: [item], page: 1, pageSize: 20, total: 1, pages: 1 });
    it("opens a failed invoice, confirms the exact amount and links to the subscription", async () => {
        const browser = userEvent.setup();
        const { requests } = mount(
            "/admin/invoices",
            () =>
                json([
                    ...grants,
                    "admin.invoices.read",
                    "admin.invoices.retry",
                    "admin.subscriptions.read",
                ]),
            (req) =>
                req.method === "POST" ? new Response(null, { status: 202 }) : directory(invoice),
        );
        await browser.click(await screen.findByRole("link", { name: "INV-404" }));
        expect(await screen.findByRole("heading", { name: "Failed billing" })).toBeVisible();
        expect(screen.getByRole("link", { name: "sub-1" })).toHaveAttribute(
            "href",
            "/admin/subscriptions/sub-1",
        );
        await browser.click(screen.getByRole("button", { name: "Retry payment" }));
        const dialog = within(screen.getByRole("alertdialog"));
        expect(dialog.getByText(/charge \$12.00/)).toBeVisible();
        await browser.selectOptions(dialog.getByRole("combobox"), "CUSTOMER_REQUEST");
        await browser.click(dialog.getByRole("button", { name: "Retry payment" }));
        const request = requests.find((r) => r.method === "POST")!;
        expect(request.url).toContain(
            "/admin/accounts/account-1/invoices/inv-1/retry?reason=CUSTOMER_REQUEST",
        );
        expect(await request.json()).toEqual({
            remaining: 1200,
            currency: "usd",
            subscriptionId: "sub-1",
        });
    });
    it("shows over-limit previews and sends only the selected subscription's override", async () => {
        const browser = userEvent.setup();
        const cards = { id: "cards", key: "max_cards", type: "limit" };
        const { requests } = mount(
            "/admin/subscriptions/sub-1",
            () =>
                json([
                    ...grants,
                    "admin.subscriptions.read",
                    "admin.subscriptions.write",
                    "admin.companies.read",
                    "admin.entitlements.read",
                    "admin.entitlements.write",
                ]),
            (req) => {
                const path = new URL(req.url).pathname;
                if (path.endsWith("/options"))
                    return json([
                        {
                            plan: "Basic",
                            planId: "basic",
                            priceId: "lower",
                            amount: 500,
                            currency: "usd",
                            cadence: "month",
                            intervalCount: 1,
                        },
                    ]);
                if (path.endsWith("/limits"))
                    return json([
                        {
                            resource: "CARDS",
                            source: "PLAN",
                            decision: { used: 4, limit: 10, remaining: 6, allowed: true },
                        },
                    ]);
                if (path.endsWith("/plans/basic/entitlements"))
                    return json([{ entitlement: cards, value: "2" }]);
                if (path.endsWith("/plans/pro/entitlements"))
                    return json([{ entitlement: cards, value: "10" }]);
                if (path.endsWith("/subscriptions/sub-1/entitlements")) return json([]);
                if (path.endsWith("/admin/entitlements")) return json([cards]);
                return directory(subscription);
            },
        );
        const select = await screen.findByLabelText(/Next plan and price/);
        await browser.selectOptions(select, "lower");
        expect(await screen.findByText("4 / 2")).toBeVisible();
        expect(screen.getByText("No capacity for additions")).toBeVisible();
        await browser.selectOptions(select, "");
        await browser.type(await screen.findByLabelText("max_cards"), "3");
        expect(await screen.findByText("4 / 3")).toBeVisible();
        await browser.click(screen.getByRole("button", { name: "Save overrides" }));
        const dialog = within(screen.getByRole("alertdialog"));
        await browser.selectOptions(dialog.getByRole("combobox"), "CUSTOMER_REQUEST");
        await browser.click(dialog.getByRole("button", { name: "Save overrides" }));
        const request = requests.find((r) => r.method === "PATCH")!;
        expect(request.url).toContain("/accounts/account-1/subscriptions/sub-1/entitlements");
        expect(await request.json()).toEqual({
            expected: {},
            planId: "pro",
            inherited: { cards: "10" },
            changes: { cards: "3" },
        });
    });
    it("hides retry for paid invoices", async () => {
        mount(
            "/admin/invoices/inv-1",
            () => json([...grants, "admin.invoices.read", "admin.invoices.retry"]),
            () => directory({ ...invoice, status: "PAID", latestOpen: false }),
        );
        expect(await screen.findByText("INV-404")).toBeVisible();
        expect(screen.queryByRole("button", { name: "Retry payment" })).toBeNull();
    });
    it("does not fetch an invoice without its grant", async () => {
        const { requests } = mount("/admin/invoices/inv-1", () => json(grants));
        expect(await screen.findByRole("alert")).toBeVisible();
        expect(requests).toHaveLength(0);
    });
});
