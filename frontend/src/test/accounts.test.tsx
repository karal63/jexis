import { loadConnectAndInitialize } from "@stripe/connect-js/pure";
import { loadStripe } from "@stripe/stripe-js/pure";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import type { SubscriptionInvoice } from "@/features/subscriptions/subscriptionsApi";
import App from "@/app/App";
import { createAppStore } from "@/app/store";
import { sessionReceived } from "@/features/auth/model/sessionSlice";
import i18n from "@/shared/i18n";

vi.mock("@stripe/stripe-js/pure", () => ({ loadStripe: vi.fn() }));
vi.mock("@stripe/connect-js/pure", () => ({ loadConnectAndInitialize: vi.fn() }));
vi.mock("@stripe/react-connect-js", () => ({
    ConnectComponentsProvider: ({ children }: { children: React.ReactNode }) => children,
    ConnectAccountManagement: () => <div aria-label="Stripe account management" role="region" />,
}));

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

const accounts = [
    {
        id: "account-1",
        firstName: "North",
        lastName: "Studio",
        email: "north@example.com",
        city: null,
        country: null,
        owner: { id: "user-1" },
    },
    {
        id: "account-2",
        firstName: "West",
        lastName: "Works",
        email: "west@example.com",
        city: null,
        country: null,
        owner: { id: "someone-else" },
    },
];

const json = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });

function mount(path = "/app/accounts") {
    const store = createAppStore();
    store.dispatch(sessionReceived(user));
    render(
        <Provider store={store}>
            <MemoryRouter initialEntries={[path]}>
                <App />
            </MemoryRouter>
        </Provider>,
    );
}

describe("account overview dashboard", () => {
    const emptyTransfers = { count: 0, amount: "0", items: [] };
    const activeSummary = {
        availableBalance: "9007199254740993",
        currency: "USD",
        walletCount: 2,
        walletBalances: [
            {
                id: "operations",
                name: "Operations",
                availableBalance: "9007199254740893",
                currency: "USD",
            },
            { id: "reserve", name: "Reserve", availableBalance: "100", currency: "USD" },
        ],
        cashFlow: { moneyIn: "20000", moneyOut: "3450", net: "16550" },
        pendingTransfers: { incoming: emptyTransfers, outgoing: emptyTransfers },
        cardPurchases: {
            total: "1234",
            days: [
                { date: "2026-12-09", amount: "1234" },
                { date: "2026-12-10", amount: "0" },
            ],
        },
        transferIssues: [
            {
                id: "returned",
                bankName: "Example Bank",
                bankAccountLast4: "1234",
                amount: "-1250",
                currency: "usd",
                status: "RETURNED",
            },
        ],
    };
    const emptySummary = {
        ...activeSummary,
        availableBalance: "0",
        walletCount: 0,
        walletBalances: [],
        cashFlow: { moneyIn: "0", moneyOut: "0", net: "0" },
        cardPurchases: { total: "0", days: [] },
        transferIssues: [],
    };
    const purchase = {
        id: "purchase",
        type: "CARD_TRANSACTION",
        amount: "-1234",
        currency: "usd",
        status: "COMPLETED",
        direction: "DEBIT",
        merchantName: "Coffee House",
        wallet: { id: "operations", name: "Operations", deleted: false },
        card: null,
        createdAt: "2026-12-09T15:00:00",
    };
    const page = (items: unknown[]) => ({
        items,
        page: 1,
        pageSize: 5,
        totalItems: items.length,
        totalPages: 1,
    });

    it("shows separate pending totals, available arrival dates and linked wallet balances", async () => {
        const incoming = {
            id: "incoming",
            bankName: "Sender Bank",
            bankAccountLast4: null,
            amount: "2500",
            currency: "usd",
            expectedArrivalDate: "2026-12-12",
        };
        const outgoing = {
            ...incoming,
            id: "outgoing",
            bankName: "Destination Bank",
            amount: "3000",
            expectedArrivalDate: null,
        };
        mockAccountApis((url) => {
            if (url.pathname.endsWith("/overview"))
                return json({
                    ...activeSummary,
                    pendingTransfers: {
                        incoming: { count: 1, amount: "2500", items: [incoming] },
                        outgoing: { count: 4, amount: "12000", items: [outgoing] },
                    },
                });
            if (url.pathname.endsWith("/transactions")) return json(page([]));
            if (url.pathname.endsWith("/transactions/incoming"))
                return json({
                    ...purchase,
                    ...incoming,
                    type: "INBOUND_TRANSFER",
                    status: "PROCESSING",
                    direction: "CREDIT",
                    merchantName: null,
                });
        });
        mount("/app/accounts/account-1");

        const pending = await screen.findByRole("region", { name: "Pending transfers" });
        expect(within(pending).getByRole("heading", { name: "Incoming" })).toBeInTheDocument();
        expect(within(pending).getByRole("heading", { name: "Outgoing" })).toBeInTheDocument();
        expect(within(pending).getByText("$120.00")).toBeInTheDocument();
        const withEstimate = within(pending).getByRole("link", {
            name: /Sender Bank.*Expected Dec 12, 2026.*\$25\.00/,
        });
        const withoutEstimate = within(pending).getByRole("link", {
            name: /Destination Bank.*\$30\.00/,
        });
        expect(within(withoutEstimate).queryByText(/Expected/)).not.toBeInTheDocument();
        expect(
            within(pending).getByRole("link", { name: "View all pending outgoing transfers" }),
        ).toHaveAttribute(
            "href",
            "/app/accounts/account-1/transactions?status=PROCESSING&type=OUTBOUND_TRANSFER",
        );
        const cash = screen.getByRole("region", { name: "Cash flow" });
        for (const [label, value] of [
            ["Money in", "$200.00"],
            ["Money out", "$34.50"],
            ["Net movement", "+$165.50"],
        ]) {
            expect(within(cash).getByText(label).nextElementSibling).toHaveTextContent(value);
        }
        const wallets = screen.getByRole("region", { name: "Wallet balances" });
        expect(
            within(wallets).getByRole("link", { name: /Operations.*90,071,992,547,408\.93/ }),
        ).toHaveAttribute("href", "/app/accounts/account-1/wallets/operations");
        expect(within(wallets).getByRole("link", { name: "Reserve $1.00" })).toHaveAttribute(
            "href",
            "/app/accounts/account-1/wallets/reserve",
        );
        await userEvent.click(withEstimate);
        expect(await screen.findByRole("heading", { name: "Sender Bank" })).toBeInTheDocument();
        expect(screen.getByText("Expected arrival").nextElementSibling).toHaveTextContent(
            "Dec 12, 2026",
        );
    });

    function mockAccountApis(
        respond: (url: URL) => Response | Promise<Response> | undefined,
        permissions = ["account.wallets.view", "account.wallets.manage"],
        onboarding = { status: "COMPLETED", externalAccountRequired: false },
    ) {
        return vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
            const url = new URL((input as Request).url);
            const path = url.pathname;
            if (path.endsWith("/permissions")) return json(permissions);
            if (path.endsWith("/onboarding")) return json(onboarding);
            if (path.endsWith("/accounts/me")) return json(page(accounts));
            const account = accounts.find(({ id }) => path.endsWith(`/accounts/${id}`));
            return account ? json(account) : ((await respond(url)) ?? json({}, 404));
        });
    }

    beforeEach(() => i18n.changeLanguage("en"));

    it("links scoped activity and exposes localized chart values to keyboard users", async () => {
        const requests = mockAccountApis((url) => {
            if (url.pathname.endsWith("/overview")) return json(activeSummary);
            if (url.pathname.endsWith("/transactions")) return json(page([purchase]));
            if (url.pathname.endsWith("/transactions/purchase")) return json(purchase);
        });
        mount("/app/accounts/account-1");

        const balance = await screen.findByRole("region", { name: "Available balance" });
        expect(within(balance).getByText(/USD\s90,071,992,547,409\.93/)).toBeInTheDocument();
        expect(within(balance).getByRole("link", { name: "View wallets" })).toHaveAttribute(
            "href",
            "/app/accounts/account-1/wallets",
        );
        const attention = screen.getByRole("region", { name: "Needs attention" });
        expect(
            within(attention).getByRole("link", { name: /Example Bank.*Returned/ }),
        ).toHaveAttribute("href", "/app/accounts/account-1/transactions/returned");
        const latest = screen.getByRole("region", { name: "Recent transactions" });
        const row = await within(latest).findByRole("link", {
            name: /Coffee House.*Operations.*-\$12\.34.*Completed/,
        });
        expect(row).toHaveAttribute("href", "/app/accounts/account-1/transactions/purchase");
        expect(within(latest).getByRole("link", { name: "View all transactions" })).toHaveAttribute(
            "href",
            "/app/accounts/account-1/transactions",
        );
        expect(
            requests.mock.calls.some(([request]) => {
                const url = new URL((request as Request).url);
                return (
                    url.pathname.endsWith("/transactions") &&
                    url.searchParams.get("pageSize") === "5" &&
                    url.searchParams.get("sortDirection") === "desc"
                );
            }),
        ).toBe(true);

        const chart = screen.getByRole("region", { name: "Card purchases" });
        const latestDay = within(chart).getByRole("button", { name: "Dec 10, $0.00" });
        latestDay.focus();
        const browser = userEvent.setup();
        await browser.keyboard("{ArrowLeft}");
        expect(within(chart).getByRole("button", { name: "Dec 9, $12.34" })).toHaveFocus();
        await i18n.changeLanguage("pl");
        const polishBalance = await screen.findByRole("region", { name: "Dostępne saldo" });
        expect(within(polishBalance).getByText("2 portfele")).toBeInTheDocument();
        expect(
            within(polishBalance).getByText(/90\s071\s992\s547\s409,93\sUSD/),
        ).toBeInTheDocument();
        expect(screen.getByRole("button", { name: /9 gru, 12,34/ })).toHaveFocus();
        await i18n.changeLanguage("en");
        await browser.click(row);
        expect(await screen.findByRole("heading", { name: "Coffee House" })).toBeInTheDocument();
    });

    it("retries summary and recent transactions separately and creates the first wallet", async () => {
        let summaries = 0;
        let activity = 0;
        let summaryAvailable = false;
        let activityAvailable = false;
        let walletCreated = false;
        mockAccountApis((url) => {
            if (url.pathname.endsWith("/overview")) {
                summaries += 1;
                if (!summaryAvailable) return json({}, 500);
                return json({ ...emptySummary, walletCount: walletCreated ? 1 : 0 });
            }
            if (url.pathname.endsWith("/transactions")) {
                activity += 1;
                return activityAvailable ? json(page([])) : json({}, 500);
            }
            if (url.pathname.endsWith("/wallets/create-treasury-account")) {
                walletCreated = true;
                return json({ id: "operations", name: "Operations" });
            }
        });
        mount("/app/accounts/account-1");
        const browser = userEvent.setup();
        const latest = await screen.findByRole("region", { name: "Recent transactions" });
        await within(latest).findByRole("button", { name: "Try again" });
        const summary = await screen.findByRole("region", { name: "Account summary" });
        const activityBeforeRetry = activity;
        summaryAvailable = true;
        await browser.click(within(summary).getByRole("button", { name: "Try again" }));
        expect(await screen.findByText("0 wallets")).toBeInTheDocument();
        expect(screen.getByText("No completed card purchases in this period.")).toBeInTheDocument();
        expect(screen.queryByRole("heading", { name: "Needs attention" })).not.toBeInTheDocument();
        expect(
            screen.queryByRole("heading", { name: "Pending transfers" }),
        ).not.toBeInTheDocument();
        expect(screen.queryByRole("heading", { name: "Wallet balances" })).not.toBeInTheDocument();
        expect(activity).toBe(activityBeforeRetry);
        const summariesBeforeActivityRetry = summaries;
        activityAvailable = true;
        await browser.click(within(latest).getByRole("button", { name: "Try again" }));
        expect(await within(latest).findByText("No transactions yet.")).toBeInTheDocument();
        expect(summaries).toBe(summariesBeforeActivityRetry);

        await browser.click(screen.getByRole("button", { name: "Create wallet" }));
        const modal = screen.getByRole("dialog", { name: "Create wallet" });
        await browser.type(
            within(modal).getByRole("textbox", { name: "Wallet name" }),
            "Operations",
        );
        await browser.click(within(modal).getByRole("button", { name: "Create wallet" }));
        expect(await screen.findByText("1 wallet")).toBeInTheDocument();
    });

    it("shows personal activity even when the member has no current cards", async () => {
        let failed = true;
        const requests = mockAccountApis((url) => {
            if (url.pathname.endsWith("/my-cards")) return failed ? json({}, 500) : json(page([]));
            if (url.pathname.endsWith("/my-transactions"))
                return json(
                    page([{ ...purchase, card: { id: "old", last4: "8790", deleted: true } }]),
                );
        }, []);
        mount("/app/accounts/account-2");
        const latest = within(await screen.findByRole("region", { name: "Recent transactions" }));
        expect(await latest.findByRole("link", { name: /Coffee House.*8790/ })).toHaveAttribute(
            "href",
            "/app/accounts/account-2/my-transactions/purchase",
        );
        expect(latest.getByRole("link", { name: "View all transactions" })).toHaveAttribute(
            "href",
            "/app/accounts/account-2/my-transactions",
        );
        const cards = within(screen.getByRole("region", { name: "My cards" }));
        failed = false;
        await userEvent.click(await cards.findByRole("button", { name: "Try again" }));
        expect(await cards.findByText(/You don’t have any cards assigned/)).toBeVisible();
        expect(cards.queryByRole("button")).toBeNull();
        expect(
            requests.mock.calls.filter(([r]) => (r as Request).url.includes("/my-transactions")),
        ).toHaveLength(1);
    });

    it.each([
        { permissions: [], onboarding: { status: "COMPLETED", externalAccountRequired: false } },
        {
            permissions: ["account.wallets.view"],
            onboarding: { status: "PENDING_VERIFICATION", externalAccountRequired: false },
        },
    ])(
        "keeps financial queries behind permissions and completed setup",
        async ({ permissions, onboarding }) => {
            const requests = mockAccountApis(() => undefined, permissions, onboarding);
            mount("/app/accounts/account-1");
            expect(
                await screen.findByRole("heading", { name: "North Studio" }),
            ).toBeInTheDocument();
            expect(
                screen.queryByRole("heading", { name: "Available balance" }),
            ).not.toBeInTheDocument();
            expect(
                requests.mock.calls.some(([request]) =>
                    /\/(overview|transactions)(\?|$)/.test((request as Request).url),
                ),
            ).toBe(false);
        },
    );

    it("replaces both sections when switching accounts while the next account loads", async () => {
        let finishSummary!: (response: Response) => void;
        let finishActivity!: (response: Response) => void;
        const nextSummary = new Promise<Response>((resolve) => {
            finishSummary = resolve;
        });
        const nextActivity = new Promise<Response>((resolve) => {
            finishActivity = resolve;
        });
        mockAccountApis((url) => {
            if (url.pathname.endsWith("/account-1/overview")) return json(activeSummary);
            if (url.pathname.endsWith("/account-1/transactions")) return json(page([purchase]));
            if (url.pathname.endsWith("/account-2/overview")) return nextSummary;
            if (url.pathname.endsWith("/account-2/transactions")) return nextActivity;
        });
        mount("/app/accounts/account-1");
        const browser = userEvent.setup();
        expect(await screen.findByText("2 wallets")).toBeInTheDocument();
        expect(await screen.findByText("Coffee House")).toBeInTheDocument();
        await browser.click(screen.getByRole("button", { name: "Switch account" }));
        await browser.click(await screen.findByRole("link", { name: /West Works/ }));
        expect(await screen.findByRole("heading", { name: "West Works" })).toBeInTheDocument();
        expect(await screen.findByText("Loading account summary…")).toBeInTheDocument();
        expect(screen.getByText("Loading recent transactions…")).toBeInTheDocument();
        expect(screen.queryByText("2 wallets")).not.toBeInTheDocument();
        expect(screen.queryByText("Coffee House")).not.toBeInTheDocument();
        finishSummary(json(emptySummary));
        finishActivity(json(page([])));
        expect(await screen.findByText("0 wallets")).toBeInTheDocument();
        expect(await screen.findByText("No transactions yet.")).toBeInTheDocument();
    });
});

describe("app entry", () => {
    beforeEach(() => localStorage.removeItem("lastVisitedAccount:user-1"));

    it("shows the account list when several accounts exist and none was visited", async () => {
        vi.spyOn(globalThis, "fetch").mockResolvedValue(
            json({ items: accounts, totalItems: 2, totalPages: 1 }),
        );
        mount("/app");
        expect(await screen.findByRole("heading", { name: "All accounts" })).toBeInTheDocument();
    });

    it("opens the only account directly and remembers it for the next visit", async () => {
        vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
            if (new URL((input as Request).url).pathname.endsWith("/permissions")) return json([]);
            const pathname = new URL((input as Request).url).pathname;
            if (pathname.endsWith("/accounts/me"))
                return json({ items: [accounts[0]], totalItems: 1, totalPages: 1 });
            if (pathname.endsWith("/accounts/account-1/onboarding"))
                return json({ status: "COMPLETED", canOnboard: false });
            if (pathname.endsWith("/accounts/account-1")) return json(accounts[0]);
            return json({}, 404);
        });
        mount("/app");
        expect(await screen.findByRole("heading", { name: "North Studio" })).toBeInTheDocument();
        await waitFor(() =>
            expect(localStorage.getItem("lastVisitedAccount:user-1")).toBe("account-1"),
        );
    });

    it("opens the remembered account when several accounts exist", async () => {
        localStorage.setItem("lastVisitedAccount:user-1", "account-2");
        const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
            if (new URL((input as Request).url).pathname.endsWith("/permissions")) return json([]);
            const pathname = new URL((input as Request).url).pathname;
            if (pathname.endsWith("/accounts/account-2/onboarding"))
                return json({ status: "COMPLETED", canOnboard: false });
            if (pathname.endsWith("/accounts/account-2")) return json(accounts[1]);
            return json({}, 404);
        });
        mount("/app");
        expect(await screen.findByRole("heading", { name: "West Works" })).toBeInTheDocument();
        expect(
            fetch.mock.calls.some(([request]) =>
                new URL((request as Request).url).pathname.endsWith("/accounts/me"),
            ),
        ).toBe(false);
    });

    it("falls back to the list and clears an unavailable account", async () => {
        localStorage.setItem("lastVisitedAccount:user-1", "deleted-account");
        vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
            if (new URL((input as Request).url).pathname.endsWith("/permissions")) return json([]);
            const pathname = new URL((input as Request).url).pathname;
            if (pathname.endsWith("/accounts/deleted-account")) return json({}, 404);
            if (pathname.endsWith("/accounts/me"))
                return json({ items: accounts, totalItems: 2, totalPages: 1 });
            return json({}, 404);
        });
        mount("/app");
        expect(await screen.findByRole("heading", { name: "All accounts" })).toBeInTheDocument();
        expect(localStorage.getItem("lastVisitedAccount:user-1")).toBeNull();
    });

    it("keeps the account list available when a choice is saved", async () => {
        localStorage.setItem("lastVisitedAccount:user-1", "account-1");
        vi.spyOn(globalThis, "fetch").mockResolvedValue(
            json({ items: accounts, totalItems: 2, totalPages: 1 }),
        );
        mount("/app/accounts");
        expect(await screen.findByRole("heading", { name: "All accounts" })).toBeInTheDocument();
    });
});

describe("account invoice history", () => {
    const path = "/app/accounts/account-1/subscription";
    const paid: SubscriptionInvoice = {
        id: "paid",
        subscriptionId: "previous",
        invoiceNumber: "JX-001",
        createdAt: "2026-11-01T22:00:00",
        amountDue: 4900,
        amountPaid: 4900,
        amountRemaining: 0,
        currency: "usd",
        status: "PAID",
        hostedInvoiceUrl: "https://invoice.stripe.com/i/paid",
        invoicePdf: "https://pay.stripe.com/invoice/paid/pdf",
    };
    const open: SubscriptionInvoice = {
        ...paid,
        id: "open",
        subscriptionId: "current",
        invoiceNumber: "JX-002",
        status: "OPEN",
        amountPaid: 900,
        amountRemaining: 4000,
        hostedInvoiceUrl: null,
        invoicePdf: null,
    };
    function mockBilling(
        invoices: (params: URLSearchParams) => Response,
        subscription: () => Response = () => new Response(null, { status: 204 }),
        pay?: () => Response,
    ) {
        return vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
            const request = input as Request;
            const { pathname, searchParams } = new URL(request.url);
            if (pathname.endsWith("/permissions")) return json(["account.subscription.manage"]);
            if (pathname.endsWith("/onboarding")) return json({ status: "COMPLETED" });
            if (pathname.endsWith("/plans")) return json([]);
            if (pathname.endsWith("/accounts/account-1/active-subscription")) return subscription();
            if (pathname.endsWith("/accounts/account-1/invoices")) return invoices(searchParams);
            if (pathname.endsWith("/invoices/pay/open") && request.method === "POST" && pay)
                return pay();
            return pathname.endsWith("/accounts/account-1") ? json(accounts[0]) : json({}, 404);
        });
    }
    const page = (items: SubscriptionInvoice[], totalPages = 1, page = 1) =>
        json({
            items,
            totalPages,
            page,
            pageSize: 20,
            totalItems: totalPages === 1 ? items.length : 21,
        });

    it("keeps historical documents accessible without an active plan and paginates server filters", async () => {
        const calls: Record<string, string>[] = [];
        mockBilling((params) => {
            calls.push(Object.fromEntries(params));
            return params.get("page") === "2"
                ? page([{ ...paid, invoiceNumber: "JX-000" }], 2, 2)
                : page([paid], 2);
        });
        mount(path);
        const browser = userEvent.setup();
        await browser.click(await screen.findByRole("link", { name: "Invoices" }));
        expect(await screen.findByText("JX-001")).toBeVisible();
        const table = within(screen.getByRole("table", { name: "Invoices" }));
        expect(table.getByText("$49.00")).toBeVisible();
        expect(table.getByRole("link", { name: "View" })).toHaveAttribute(
            "href",
            paid.hostedInvoiceUrl,
        );
        expect(table.getByRole("link", { name: "PDF" })).toHaveAttribute("href", paid.invoicePdf);
        expect(table.queryByRole("button", { name: "Pay" })).toBeNull();
        expect(calls.at(-1)).toEqual({ page: "1", pageSize: "20" });
        await browser.click(screen.getByRole("button", { name: "Next" }));
        await screen.findByText("JX-000");
        await browser.selectOptions(screen.getByRole("combobox", { name: "Status" }), "PAID");
        await screen.findByText("JX-001");
        expect(calls.at(-1)).toEqual({ page: "1", pageSize: "20", status: "PAID" });
        await browser.click(
            within(screen.getByRole("navigation", { name: "Subscription" })).getByRole("link", {
                name: "Overview",
            }),
        );
        expect(await screen.findByRole("heading", { name: "Subscription plans" })).toBeVisible();
    });
    it("handles date filters, retries failed loads and clears filters for a free account", async () => {
        const calls: Record<string, string>[] = [];
        mockBilling(
            (params) => {
                calls.push(Object.fromEntries(params));
                return calls.length === 1 ? json({}, 500) : page([]);
            },
            () => json({ code: "free", name: "Free" }),
        );
        mount(path + "/invoices?from=2026-12-01&to=2026-12-31");
        const browser = userEvent.setup();
        await browser.click(await screen.findByRole("button", { name: "Try again" }));
        expect(await screen.findByText("No results match these filters.")).toBeVisible();
        expect(calls.at(-1)).toMatchObject({ from: "2026-12-01", to: "2026-12-31" });
        await browser.click(screen.getByRole("button", { name: "Clear filters" }));
        expect(await screen.findByText(/No invoices yet/)).toBeVisible();
        expect(calls.at(-1)).toEqual({ page: "1", pageSize: "20" });
    });
    it("only offers payment for the current payable invoice and refreshes the list after confirmation", async () => {
        let confirmed = false;
        const pay = vi.fn(() => new Response(null, { status: 204 }));
        mockBilling(
            () =>
                page(
                    confirmed
                        ? [{ ...paid, invoiceNumber: "JX-002" }]
                        : [
                              open,
                              {
                                  ...open,
                                  id: "older",
                                  invoiceNumber: null,
                                  hostedInvoiceUrl: "https://invoice.stripe.com.example.org",
                                  invoicePdf: "javascript:void(0)",
                              },
                          ],
                ),
            () =>
                json({
                    code: "growth",
                    name: "Growth",
                    status: confirmed ? "ACTIVE" : "PAST_DUE",
                    subscriptionId: "current",
                    payableInvoiceId: confirmed ? null : "open",
                }),
            pay,
        );
        mount(path + "/invoices");
        const browser = userEvent.setup();
        const table = within(await screen.findByRole("table", { name: "Invoices" }));
        await browser.click(await table.findByRole("button", { name: "Pay" }));
        expect(table.queryByRole("link", { hidden: true })).toBeNull();
        expect(pay).not.toHaveBeenCalled();
        expect(within(screen.getByRole("alertdialog")).getByText("$40.00")).toBeVisible();
        await browser.click(screen.getByRole("button", { name: "Pay invoice" }));
        const refresh = await table.findByRole("button", { name: "Refresh status" });
        expect(table.getByRole("button", { name: "Pay" })).toBeDisabled();
        expect(pay).toHaveBeenCalledOnce();
        confirmed = true;
        await waitFor(() => expect(refresh).toBeEnabled());
        await browser.click(refresh);
        expect(await table.findByText("Paid")).toBeVisible();
        expect(table.queryByRole("button", { name: "Pay" })).toBeNull();
    });
    it("redirects users without subscription permission before fetching invoices", async () => {
        const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
            const { pathname } = new URL((input as Request).url);
            if (pathname.endsWith("/permissions")) return json([]);
            if (pathname.endsWith("/onboarding")) return json({ status: "COMPLETED" });
            return pathname.endsWith("/accounts/account-1") ? json(accounts[0]) : json({}, 404);
        });
        mount(path + "/invoices");
        await screen.findByRole("button", { name: "Switch account" });
        expect(
            fetch.mock.calls.some(([input]) => (input as Request).url.includes("/invoices")),
        ).toBe(false);
    });
});

describe("subscription plans", () => {
    it.each([true, false])(
        "shows the ordered catalog for Free or an account without a subscription (%s)",
        async (hasFreeSubscription) => {
            const plan = (code: string, name: string, unitAmount: number) => ({
                id: code,
                code,
                name,
                description: `${name} description`,
                defaultPrice: { currency: "usd", unitAmount, interval: "month", intervalCount: 1 },
            });
            const enterprise = { ...plan("enterprise", "Enterprise", 0), defaultPrice: null };
            const growth = plan("growth", "Growth", 3900);
            const free = {
                ...plan("free", "Free", 0),
                limits: [
                    { resource: "CARDS", limit: "1" },
                    { resource: "MEMBERS", limit: "1" },
                    { resource: "CARDHOLDERS", limit: "1" },
                    { resource: "WALLETS", limit: "0" },
                ],
            };
            const starter = plan("starter", "Starter", 1900);
            const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
                const { pathname } = new URL((input as Request).url);
                if (pathname.endsWith("/permissions")) return json(["account.subscription.manage"]);
                if (pathname.endsWith("/onboarding")) return json({ status: "COMPLETED" });
                if (pathname.endsWith("/plans")) return json([enterprise, growth, free, starter]);
                if (pathname.endsWith("/accounts/account-1/active-subscription"))
                    return hasFreeSubscription
                        ? json({
                              ...free,
                              limits: [{ resource: "CARDS", limit: "3" }, ...free.limits.slice(1)],
                          })
                        : new Response(null, { status: 204 });
                return pathname.endsWith("/accounts/account-1") ? json(accounts[0]) : json({}, 404);
            });

            mount("/app/accounts/account-1");
            const browser = userEvent.setup();
            await browser.click(await screen.findByRole("link", { name: "Upgrade" }));
            await screen.findByRole("heading", { name: "Subscription plans" });
            const planList = await screen.findByRole("list", { name: "Available plans" });
            const switcher = screen.getByRole("button", { name: "Switch account" });
            if (hasFreeSubscription) {
                expect(await within(switcher).findByText("Free")).toBeInTheDocument();
            } else {
                expect(within(switcher).queryByText("Free")).toBeNull();
            }
            const planCards = within(planList)
                .getAllByRole("listitem")
                .filter((item) => item.parentElement === planList);
            const freeCard = within(planCards[0]);
            expect(freeCard.getByText("Free description")).toBeVisible();
            const limits = freeCard.getByRole("list", { name: "Plan limits" });
            expect(
                within(limits)
                    .getAllByRole("listitem")
                    .map((row) => row.textContent),
            ).toEqual([
                hasFreeSubscription ? "3 cards" : "1 card",
                "1 member",
                "1 cardholder",
                "0 wallets",
            ]);
            expect(planCards.map((card) => within(card).getByRole("heading").textContent)).toEqual([
                "Free",
                "Starter",
                "Growth",
                "Enterprise",
            ]);
            expect(
                within(planCards[0]).getByRole("button", { name: "Current plan" }),
            ).toBeDisabled();
            expect(within(planCards[1]).getByText("$19.00")).toBeInTheDocument();
            expect(
                within(planCards[1]).getByRole("button", { name: "Upgrade to Starter" }),
            ).toBeEnabled();
            expect(
                within(planCards[2]).getByRole("button", { name: "Upgrade to Growth" }),
            ).toBeEnabled();
            expect(within(planCards[3]).getByText("Custom pricing")).toBeInTheDocument();

            await browser.click(
                within(planCards[3]).getByRole("button", { name: "Contact sales" }),
            );
            const contact = screen.getByRole("dialog", { name: "Contact sales" });
            expect(contact).toHaveTextContent("Enterprise sales contact is coming soon.");
            await browser.click(within(contact).getByRole("button", { name: "Close" }));
            expect(
                fetch.mock.calls.some(([request]) => (request as Request).method === "POST"),
            ).toBe(false);
            try {
                await i18n.changeLanguage("pl");
                expect(
                    await freeCard.findByText(hasFreeSubscription ? "3 karty" : "1 karta"),
                ).toBeVisible();
                expect(freeCard.getByText("1 posiadacz karty")).toBeVisible();
                expect(freeCard.getByText("0 portfeli")).toBeVisible();
            } finally {
                await i18n.changeLanguage("en");
            }
        },
    );

    it("shows the past-due plan and lets the user confirm its downgrade", async () => {
        const proPlus = {
            id: "pro-plus",
            limits: [{ resource: "WALLETS", limit: "4" }],
            name: "PRO+",
            code: "pro-plus",
            defaultPrice: {
                id: "pro-plus-month",
                currency: "usd",
                unitAmount: 2999,
                interval: "month",
                intervalCount: 1,
            },
        };
        const megaPro = {
            id: "mega-pro",
            name: "Mega PRO",
            code: "mega-pro",
            defaultPrice: { ...proPlus.defaultPrice, id: "mega-pro-month", unitAmount: 1200 },
        };
        const posted: unknown[] = [];
        vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
            const request = input as Request;
            const { pathname } = new URL(request.url);
            if (pathname.endsWith("/permissions")) return json(["account.subscription.manage"]);
            if (pathname.endsWith("/onboarding")) return json({ status: "COMPLETED" });
            if (pathname.endsWith("/plans")) return json([proPlus, megaPro]);
            if (pathname.endsWith("/subscriptions/checkout") && request.method === "POST") {
                posted.push(await request.json());
                return new Response(null, { status: 204 });
            }
            if (pathname.endsWith("/accounts/account-1/active-subscription"))
                return json({
                    ...proPlus,
                    limits: [{ resource: "WALLETS", limit: "6" }],
                    subscriptionId: "subscription-1",
                    status: "PAST_DUE",
                    currentPeriodEnd: "2027-02-03T06:46:53Z",
                    cancelAtPeriodEnd: false,
                    canCancel: true,
                    payableInvoiceId: "past-due-invoice",
                    priceId: proPlus.defaultPrice.id,
                    priceChanges: { [megaPro.defaultPrice.id]: "DOWNGRADE" },
                });
            return pathname.endsWith("/accounts/account-1") ? json(accounts[0]) : json({}, 404);
        });

        mount("/app/accounts/account-1/subscription");
        const summary = await screen.findByRole("region", { name: "Current plan" });
        expect(within(summary).getByRole("heading", { name: "PRO+" })).toBeInTheDocument();
        expect(within(summary).getByRole("status")).toHaveTextContent("Past due");
        expect(within(summary).getByRole("button", { name: "Pay" })).toBeEnabled();
        expect(
            within(summary).queryByRole("button", { name: "Cancel subscription" }),
        ).not.toBeInTheDocument();
        expect(screen.queryByText("Next billing date")).not.toBeInTheDocument();
        const plans = await screen.findByRole("list", { name: "Available plans" });
        expect(within(plans).getByRole("button", { name: "Current plan" })).toBeDisabled();
        expect(within(plans).getByText("6 wallets")).toBeVisible();
        expect(within(plans).queryByText("4 wallets")).toBeNull();
        const browser = userEvent.setup();
        await browser.click(within(plans).getByRole("button", { name: "Downgrade to Mega PRO" }));
        const dialog = screen.getByRole("dialog", { name: "Switch to Mega PRO?" });
        expect(posted).toEqual([]);
        await browser.click(within(dialog).getByRole("button", { name: "Confirm plan change" }));
        expect(await screen.findByText("Your plan change was submitted.")).toBeInTheDocument();
        expect(posted).toEqual([
            { accountId: "account-1", planId: megaPro.id, priceId: megaPro.defaultPrice.id },
        ]);
    });

    it.each([
        ["link", "Stripe Link"],
        ["amazon_pay", "Amazon Pay"],
    ])(
        "changes a paid subscription to %s and refreshes the billing summary",
        async (type, label) => {
            const firstCard = {
                id: "pm_visa",
                type: "card",
                brand: "visa",
                last4: "4242",
                expMonth: "5",
                expYear: "2029",
            };
            const wallet = { id: "pm_wallet", type, createdAt: "2026-12-03T19:00:00Z" };
            let currentMethod: typeof firstCard | typeof wallet = firstCard;
            const updates: unknown[] = [];
            const growth = {
                id: "growth",
                name: "Growth",
                code: "growth",
                defaultPrice: {
                    id: "growth-month",
                    currency: "usd",
                    unitAmount: 3900,
                    interval: "month",
                    intervalCount: 1,
                },
            };
            vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
                const request = input as Request;
                const { pathname } = new URL(request.url);
                if (pathname.endsWith("/permissions")) return json(["account.subscription.manage"]);
                if (pathname.endsWith("/onboarding")) return json({ status: "COMPLETED" });
                if (pathname.endsWith("/plans")) return json([growth]);
                if (pathname.endsWith("/me/payment-methods"))
                    return json([firstCard, wallet, { id: "pm_blik", type: "blik" }]);
                if (pathname.endsWith("/subscriptions/subscription-1/payment-method")) {
                    if (request.method === "GET") return json(currentMethod);
                    updates.push(await request.json());
                    currentMethod = wallet;
                    return new Response(null, { status: 204 });
                }
                if (pathname.endsWith("/accounts/account-1/active-subscription")) {
                    return json({
                        ...growth,
                        subscriptionId: "subscription-1",
                        status: "ACTIVE",
                        canCancel: true,
                        canChangePaymentMethod: true,
                    });
                }
                return pathname.endsWith("/accounts/account-1") ? json(accounts[0]) : json({}, 404);
            });

            mount("/app/accounts/account-1/subscription");
            const browser = userEvent.setup();
            const summary = await screen.findByRole("region", { name: "Current plan" });
            expect(await within(summary).findByText("Visa •••• 4242")).toBeInTheDocument();
            await browser.click(
                within(summary).getByRole("button", { name: "Change payment method" }),
            );
            const dialog = screen.getByRole("dialog", { name: "Change payment method" });
            const select = await within(dialog).findByRole("combobox", {
                name: "Saved payment method",
            });
            expect(within(select).queryByRole("option", { name: /Visa/ })).toBeNull();
            expect(within(select).queryByRole("option", { name: /BLIK/ })).toBeNull();
            await browser.selectOptions(select, "pm_wallet");
            expect(updates).toEqual([]);
            await browser.click(
                within(dialog).getByRole("button", { name: "Save payment method" }),
            );
            expect(await within(summary).findByText(label)).toBeInTheDocument();
            expect(updates).toEqual([{ paymentMethodId: "pm_wallet" }]);
        },
    );

    it("retries the outstanding invoice and restores cancellation after payment confirmation", async () => {
        let attempts = 0;
        let confirmed = false;
        const growth = {
            id: "growth",
            name: "Growth",
            code: "growth",
            defaultPrice: {
                id: "growth-month",
                currency: "usd",
                unitAmount: 3900,
                interval: "month",
                intervalCount: 1,
            },
        };
        vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
            const request = input as Request;
            const { pathname } = new URL(request.url);
            if (pathname.endsWith("/permissions")) return json(["account.subscription.manage"]);
            if (pathname.endsWith("/onboarding")) return json({ status: "COMPLETED" });
            if (pathname.endsWith("/plans")) return json([growth]);
            if (pathname.endsWith("/invoices/pay/past-due-invoice") && request.method === "POST") {
                attempts++;
                return attempts === 1 ? json({}, 500) : new Response(null, { status: 204 });
            }
            if (pathname.endsWith("/accounts/account-1/active-subscription"))
                return json({
                    ...growth,
                    priceId: growth.defaultPrice.id,
                    subscriptionId: "subscription-1",
                    status: confirmed ? "ACTIVE" : "PAST_DUE",
                    payableInvoiceId: confirmed ? null : "past-due-invoice",
                    cancelAtPeriodEnd: false,
                    canCancel: true,
                });
            return pathname.endsWith("/accounts/account-1") ? json(accounts[0]) : json({}, 404);
        });

        mount("/app/accounts/account-1/subscription");
        const browser = userEvent.setup();
        const summary = await screen.findByRole("region", { name: "Current plan" });
        await browser.click(within(summary).getByRole("button", { name: "Pay" }));
        const dialog = screen.getByRole("alertdialog", { name: "Pay the outstanding invoice?" });
        expect(attempts).toBe(0);
        const payInvoice = within(dialog).getByRole("button", { name: "Pay invoice" });
        await browser.click(payInvoice);
        expect(await within(dialog).findByRole("alert")).toHaveTextContent("Payment failed");
        await browser.click(payInvoice);
        expect(await screen.findByText("Payment submitted. Waiting for confirmation.")).toHaveClass(
            "sr-only",
        );
        expect(within(summary).getByRole("button", { name: "Pay" })).toBeDisabled();
        expect(attempts).toBe(2);

        confirmed = true;
        await waitFor(() =>
            expect(within(summary).getByRole("button", { name: "Refresh status" })).toBeEnabled(),
        );
        await browser.click(within(summary).getByRole("button", { name: "Refresh status" }));
        expect(
            await within(summary).findByRole("button", { name: "Cancel subscription" }),
        ).toBeInTheDocument();
        expect(within(summary).queryByRole("button", { name: "Pay" })).not.toBeInTheDocument();
    });

    it("checks out the displayed yearly price and refreshes the account after a direct change", async () => {
        const monthly = {
            id: "growth-month",
            currency: "usd",
            unitAmount: 3900,
            interval: "month",
            intervalCount: 1,
        };
        const yearly = { ...monthly, id: "growth-year", unitAmount: 39000, interval: "year" };
        const growth = {
            id: "growth",
            name: "Growth",
            code: "growth",
            defaultPrice: monthly,
            prices: [monthly, yearly],
        };
        const posted: unknown[] = [];
        let changed = false;
        vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
            const request = input as Request;
            const { pathname } = new URL(request.url);
            if (pathname.endsWith("/permissions")) return json(["account.subscription.manage"]);
            if (pathname.endsWith("/onboarding")) return json({ status: "COMPLETED" });
            if (pathname.endsWith("/plans")) return json([growth]);
            if (pathname.endsWith("/subscriptions/checkout") && request.method === "POST") {
                posted.push(await request.json());
                if (posted.length === 1)
                    return json({ code: "SUBSCRIPTION_OPERATION_IN_PROGRESS" }, 409);
                changed = true;
                return new Response(null, { status: 204 });
            }
            if (pathname.endsWith("/accounts/account-2/active-subscription"))
                return changed
                    ? json({
                          ...growth,
                          subscriptionId: "subscription-2",
                          status: "ACTIVE",
                          priceId: yearly.id,
                          priceInterval: "year",
                      })
                    : new Response(null, { status: 204 });
            return pathname.endsWith("/accounts/account-2") ? json(accounts[1]) : json({}, 404);
        });

        mount("/app/accounts/account-2/subscription");
        const browser = userEvent.setup();
        const toggle = await screen.findByRole("group", { name: "Billing period" });
        expect(within(toggle).getByRole("button", { name: "Monthly" })).toHaveAttribute(
            "aria-pressed",
            "true",
        );
        expect(screen.getByText("$39.00")).toBeInTheDocument();
        await browser.click(within(toggle).getByRole("button", { name: "Yearly" }));
        expect(screen.getByText("$390.00")).toBeInTheDocument();
        expect(screen.queryByText("$39.00")).not.toBeInTheDocument();
        await browser.click(await screen.findByRole("button", { name: "Upgrade to Growth" }));
        expect(await screen.findByRole("alert")).toHaveTextContent(
            "A subscription change is already in progress.",
        );
        await browser.click(screen.getByRole("button", { name: "Upgrade to Growth" }));
        expect(
            await screen.findByRole("heading", { name: "Subscription", level: 1 }),
        ).toBeInTheDocument();
        expect(screen.getByRole("heading", { name: "Growth", level: 2 })).toBeInTheDocument();
        const switcher = screen.getByRole("button", { name: "Switch account" });
        expect(await within(switcher).findByText("Growth")).toBeInTheDocument();
        expect(posted).toEqual([
            { accountId: "account-2", planId: "growth", priceId: "growth-year" },
            { accountId: "account-2", planId: "growth", priceId: "growth-year" },
        ]);
    });

    it("shows the paid plan above the catalog and confirms billing changes for the selected account", async () => {
        const periodEnd = "2027-01-15T12:00:00Z";
        const paid = {
            id: "growth",
            name: "Growth",
            code: "growth",
            subscriptionId: "subscription-2",
            status: "ACTIVE",
            currentPeriodEnd: periodEnd,
            planChanges: { starter: "DOWNGRADE", scale: "UPGRADE" },
            priceId: "growth-month",
            priceInterval: "month",
            priceChanges: {
                "starter-month": "DOWNGRADE",
                "scale-month": "UPGRADE",
                "growth-year": "CHANGE_INTERVAL",
            },
        };
        const catalogPlan = (id: string, name: string, unitAmount: number) => ({
            id,
            name,
            code: id,
            defaultPrice: {
                id: `${id}-month`,
                currency: "usd",
                unitAmount,
                interval: "month",
                intervalCount: 1,
            },
        });
        const growth = catalogPlan("growth", "Growth", 3900);
        const yearlyGrowth = {
            ...growth.defaultPrice,
            id: "growth-year",
            unitAmount: 46800,
            interval: "year",
        };
        const postedChanges: unknown[] = [];
        let scheduled = false;
        const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
            const request = input as Request;
            const { pathname } = new URL(request.url);
            if (pathname.endsWith("/permissions")) return json(["account.subscription.manage"]);
            if (pathname.endsWith("/onboarding")) return json({ status: "COMPLETED" });
            if (pathname.endsWith("/plans"))
                return json([
                    {
                        id: "enterprise",
                        name: "Enterprise",
                        code: "enterprise",
                        defaultPrice: null,
                    },
                    { ...growth, prices: [growth.defaultPrice, yearlyGrowth] },
                    catalogPlan("free", "Free", 0),
                    catalogPlan("starter", "Starter", 1900),
                    catalogPlan("scale", "Scale", 5900),
                ]);
            if (pathname.endsWith("/subscriptions/checkout") && request.method === "POST") {
                postedChanges.push(await request.json());
                return new Response(null, { status: 204 });
            }
            if (pathname.endsWith("/accounts/me"))
                return json({ items: accounts, totalItems: 2, totalPages: 1 });
            if (pathname.endsWith("/accounts/account-1/active-subscription"))
                return json({
                    ...paid,
                    id: "starter",
                    name: "Starter",
                    code: "starter",
                    subscriptionId: "subscription-1",
                    currentPeriodEnd: null,
                    canCancel: true,
                    planChanges: { growth: "UPGRADE", scale: "UPGRADE" },
                    priceId: "starter-month",
                    priceChanges: {
                        "growth-month": "UPGRADE",
                        "scale-month": "UPGRADE",
                        "growth-year": "UPGRADE",
                    },
                });
            if (pathname.endsWith("/accounts/account-2/active-subscription"))
                return json({ ...paid, cancelAtPeriodEnd: scheduled, canCancel: !scheduled });
            if (
                pathname.endsWith("/subscriptions/subscription-2/cancel") &&
                request.method === "POST"
            ) {
                scheduled = true;
                return new Response(null, { status: 204 });
            }
            const account = accounts.find(({ id }) => pathname.endsWith(`/accounts/${id}`));
            return account ? json(account) : json({}, 404);
        });

        mount("/app/accounts/account-1/subscription");
        const browser = userEvent.setup();
        await screen.findByRole("heading", { name: "Starter", level: 2 });
        expect(screen.queryByText("Next billing date")).not.toBeInTheDocument();
        await browser.click(screen.getByRole("button", { name: "Switch account" }));
        const switcher = screen.getByRole("dialog", { name: "Switch account" });
        await browser.click(await within(switcher).findByRole("link", { name: "West Works" }));
        const summary = await screen.findByRole("region", { name: "Current plan" });
        expect(within(summary).getByRole("heading", { name: "Growth" })).toBeInTheDocument();
        const plans = await screen.findByRole("list", { name: "Available plans" });
        expect(
            summary.compareDocumentPosition(plans) & Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy();
        const cards = within(plans)
            .getAllByRole("listitem")
            .filter((item) => item.parentElement === plans);
        expect(cards.map((card) => within(card).getByRole("heading").textContent)).toEqual([
            "Free",
            "Starter",
            "Growth",
            "Scale",
            "Enterprise",
        ]);
        expect(within(cards[0]).getByRole("button", { name: "Unavailable" })).toBeDisabled();
        expect(within(cards[2]).getByRole("button", { name: "Current plan" })).toBeDisabled();
        expect(within(cards[3]).getByRole("button", { name: "Upgrade to Scale" })).toHaveClass(
            "text-brand-leaf",
        );
        expect(
            within(cards[3]).getByRole("button", { name: "Upgrade to Scale" }),
        ).toHaveTextContent(/^Upgrade$/);
        expect(within(cards[4]).getByRole("button", { name: "Contact sales" })).toBeEnabled();
        expect(screen.getByText("Next billing date")).toBeInTheDocument();
        const dateLabel = new Intl.DateTimeFormat("en", { dateStyle: "long" }).format(
            new Date(periodEnd),
        );
        expect(screen.getByText(dateLabel)).toHaveAttribute("datetime", periodEnd);

        const toggle = screen.getByRole("group", { name: "Billing period" });
        await browser.click(within(toggle).getByRole("button", { name: "Yearly" }));
        expect(within(plans).queryByRole("heading", { name: "Starter" })).not.toBeInTheDocument();
        await browser.click(within(plans).getByRole("button", { name: "Switch billing period" }));
        const cadence = screen.getByRole("dialog", { name: "Switch to Growth?" });
        expect(cadence).toHaveTextContent("$468.00 · Billed annually");
        expect(cadence).toHaveTextContent("Your billing period will change at the next renewal.");
        await browser.click(within(cadence).getByRole("button", { name: "Keep current plan" }));
        await browser.click(within(toggle).getByRole("button", { name: "Monthly" }));

        const downgrade = within(plans).getByRole("button", { name: "Downgrade to Starter" });
        expect(downgrade).toHaveTextContent(/^Downgrade$/);
        expect(downgrade).toHaveClass("bg-transparent");
        await browser.click(downgrade);
        const planChange = screen.getByRole("dialog", { name: "Switch to Starter?" });
        await browser.click(within(planChange).getByRole("button", { name: "Keep current plan" }));
        expect(postedChanges).toEqual([]);
        await browser.click(downgrade);
        await browser.click(screen.getByRole("button", { name: "Confirm plan change" }));
        expect(await screen.findByText("Your plan change was submitted.")).toBeInTheDocument();
        expect(postedChanges).toEqual([
            { accountId: "account-2", planId: "starter", priceId: "starter-month" },
        ]);

        const cancel = screen.getByRole("button", { name: "Cancel subscription" });
        await waitFor(() => expect(cancel).toBeEnabled());
        await browser.click(cancel);
        const confirmation = screen.getByRole("alertdialog", { name: "Cancel this subscription?" });
        await browser.click(
            within(confirmation).getByRole("button", { name: "Keep subscription" }),
        );
        expect(scheduled).toBe(false);

        await browser.click(cancel);
        await browser.click(screen.getByRole("button", { name: "Confirm cancellation" }));
        expect(await screen.findByText("Cancellation scheduled")).toBeInTheDocument();
        expect(screen.getByText("Access ends on")).toBeInTheDocument();
        expect(screen.queryByText("Next billing date")).not.toBeInTheDocument();
        expect(
            screen.queryByRole("button", { name: "Cancel subscription" }),
        ).not.toBeInTheDocument();
        expect(scheduled).toBe(true);
        await waitFor(() =>
            expect(
                fetch.mock.calls.filter(([input]) =>
                    (input as Request).url.endsWith("/accounts/account-2/active-subscription"),
                ),
            ).toHaveLength(3),
        );
    });
});

describe("all accounts", () => {
    it("creates an account once, opens it, and refreshes the account list", async () => {
        let finishCreation!: (response: Response) => void;
        let created = false;
        let onboardingStatus = "NOT_STARTED";
        const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
            if (new URL((input as Request).url).pathname.endsWith("/permissions"))
                return json(["account.settings.manage", "account.onboarding.manage"]);
            const request = input as Request;
            const url = new URL(request.url);
            if (url.pathname.endsWith("/accounts/create")) {
                return new Promise<Response>((resolve) => {
                    finishCreation = (response) => {
                        created = true;
                        resolve(response);
                    };
                });
            }
            if (url.pathname.endsWith("/accounts/account-1/onboarding")) {
                if (request.method === "POST") onboardingStatus = "PENDING_VERIFICATION";
                return json({ status: onboardingStatus, canOnboard: true, url: null });
            }
            if (url.pathname.endsWith("/accounts/account-1")) return json(accounts[0]);
            if (url.pathname.endsWith("/accounts/me"))
                return json({
                    items: created ? [accounts[0]] : [],
                    page: 1,
                    pageSize: 12,
                    totalItems: created ? 1 : 0,
                    totalPages: created ? 1 : 0,
                });
            return json({}, 404);
        });
        mount();
        const browser = userEvent.setup();
        await screen.findByRole("heading", { name: "No accounts yet" });
        await browser.click(screen.getByRole("button", { name: "Create account" }));
        expect(
            screen.getByRole("alertdialog", { name: "Create a new account?" }),
        ).toBeInTheDocument();
        expect(finishCreation).toBeUndefined();
        await browser.click(screen.getByRole("button", { name: "Create account" }));
        const pendingButton = screen.getByRole("button", { name: "Creating account…" });
        expect(pendingButton).toBeDisabled();
        expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
        await browser.keyboard("{Escape}");
        expect(screen.getByRole("alertdialog")).toBeInTheDocument();
        expect(screen.getByRole("status")).toHaveTextContent("Creating account…");
        await browser.click(pendingButton);
        await waitFor(() => expect(finishCreation).toBeTypeOf("function"));
        const requests = fetch.mock.calls
            .map(([input]) => input as Request)
            .filter((request) => new URL(request.url).pathname.endsWith("/accounts/create"));
        expect(requests).toHaveLength(1);
        expect(requests[0].method).toBe("POST");
        expect(requests[0].credentials).toBe("include");
        expect(await requests[0].clone().text()).toBe("");
        finishCreation(json(accounts[0]));

        expect(
            await screen.findByRole("heading", { name: "North Studio", level: 1 }),
        ).toBeInTheDocument();
        await browser.click(screen.getByRole("button", { name: "Start onboarding" }));
        expect(await screen.findByText("Verification in progress")).toBeInTheDocument();
        expect(
            screen.queryByRole("navigation", { name: "Account overview" }),
        ).not.toBeInTheDocument();
        expect(fetch).toHaveBeenCalledWith(
            expect.objectContaining({
                method: "POST",
                url: expect.stringContaining("/accounts/account-1/onboarding"),
            }),
        );
        await browser.click(screen.getByRole("link", { name: "All accounts" }));
        expect(await screen.findByRole("link", { name: "Open North Studio" })).toBeInTheDocument();
    });

    it("shows creation errors and lets the user retry", async () => {
        let attempts = 0;
        vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
            if (new URL((input as Request).url).pathname.endsWith("/permissions"))
                return json(["account.settings.manage", "account.onboarding.manage"]);
            const url = new URL((input as Request).url);
            if (url.pathname.endsWith("/accounts/create")) {
                attempts++;
                return attempts === 1
                    ? json({ code: "USER_NOT_ACTIVATED" }, 403)
                    : json(accounts[0]);
            }
            if (url.pathname.endsWith("/accounts/account-1")) return json(accounts[0]);
            if (url.pathname.endsWith("/accounts/account-1/onboarding"))
                return json({ status: "NOT_STARTED", canOnboard: true, url: null });
            return json({ items: [], page: 1, pageSize: 12, totalItems: 0, totalPages: 0 });
        });
        mount();
        const browser = userEvent.setup();
        await screen.findByRole("heading", { name: "No accounts yet" });
        await browser.click(screen.getByRole("button", { name: "Create account" }));
        await browser.click(screen.getByRole("button", { name: "Create account" }));
        expect(await screen.findByRole("alert")).toHaveTextContent(
            "Your account is not activated.",
        );
        expect(screen.getByRole("alertdialog")).toBeInTheDocument();
        await browser.click(screen.getByRole("button", { name: "Create account" }));
        expect(
            await screen.findByRole("heading", { name: "North Studio", level: 1 }),
        ).toBeInTheDocument();
        expect(attempts).toBe(2);
    });

    it("cancels or dismisses confirmation without creating an account", async () => {
        const fetch = vi
            .spyOn(globalThis, "fetch")
            .mockImplementation(async (input) =>
                new URL((input as Request).url).pathname.endsWith("/me/invitations")
                    ? json([])
                    : json({ items: [], page: 1, pageSize: 12, totalItems: 0, totalPages: 0 }),
            );
        mount();
        const browser = userEvent.setup();
        await screen.findByRole("heading", { name: "No accounts yet" });
        const opener = screen.getByRole("button", { name: "Create account" });
        await browser.click(opener);
        expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
        await browser.click(screen.getByRole("button", { name: "Cancel" }));
        expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
        expect(opener).toHaveFocus();
        await browser.click(opener);
        await browser.keyboard("{Escape}");
        expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
        expect(opener).toHaveFocus();
        expect(fetch.mock.calls.some(([input]) => (input as Request).method === "POST")).toBe(
            false,
        );
    });

    it("confirms deletion, lets the owner retry a failure, and refreshes the account list", async () => {
        let deleted = false;
        let finishDeletion!: (response: Response) => void;
        const deleteRequest = vi.fn(
            () =>
                new Promise<Response>((resolve) => {
                    finishDeletion = resolve;
                }),
        );
        vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
            if (new URL((input as Request).url).pathname.endsWith("/permissions"))
                return json([
                    "account.settings.manage",
                    "account.onboarding.manage",
                    "account.delete",
                ]);
            const request = input as Request;
            const { pathname } = new URL(request.url);
            if (pathname.endsWith("/accounts/account-1/delete") && request.method === "POST")
                return deleteRequest();
            if (pathname.endsWith("/accounts/me"))
                return json({
                    items: deleted ? [] : [accounts[0]],
                    page: 1,
                    pageSize: 12,
                    totalItems: deleted ? 0 : 1,
                    totalPages: deleted ? 0 : 1,
                });
            if (deleted) return json({ code: "ACCOUNT_NOT_FOUND" }, 404);
            if (pathname.endsWith("/accounts/account-1")) return json(accounts[0]);
            if (pathname.endsWith("/onboarding"))
                return json({ status: "COMPLETED", canOnboard: true, canDelete: true });
            return json({}, 404);
        });
        vi.stubEnv("VITE_STRIPE_PUBLISHABLE_KEY", "");
        try {
            mount();
            const browser = userEvent.setup();
            await browser.click(await screen.findByRole("link", { name: "Open North Studio" }));
            await browser.click(await screen.findByRole("button", { name: "Profile menu" }));
            await browser.click(screen.getByRole("link", { name: "Account settings" }));

            const trigger = await screen.findByRole("button", { name: "Delete account" });
            await browser.click(trigger);
            const dialog = within(
                screen.getByRole("alertdialog", { name: "Delete this business account?" }),
            );
            expect(dialog.getByText(/Deleting North Studio will close/)).toBeInTheDocument();
            expect(dialog.getByRole("button", { name: "Cancel" })).toHaveFocus();
            await browser.click(dialog.getByRole("button", { name: "Cancel" }));
            await waitFor(() => expect(trigger).toHaveFocus());
            expect(deleteRequest).not.toHaveBeenCalled();

            await browser.click(trigger);
            const confirmation = within(screen.getByRole("alertdialog"));
            await browser.click(confirmation.getByRole("button", { name: "Delete account" }));
            const pending = confirmation.getByRole("button", { name: "Deleting account…" });
            expect(pending).toBeDisabled();
            await browser.keyboard("{Escape}");
            expect(screen.getByRole("alertdialog")).toBeInTheDocument();
            await browser.click(pending);
            expect(deleteRequest).toHaveBeenCalledTimes(1);
            finishDeletion(json({ message: "Temporary deletion failure" }, 500));
            expect(await confirmation.findByRole("alert")).toHaveTextContent(
                "Something went wrong. Please try again.",
            );

            await browser.click(confirmation.getByRole("button", { name: "Delete account" }));
            await waitFor(() => expect(deleteRequest).toHaveBeenCalledTimes(2));
            deleted = true;
            finishDeletion(new Response("Account has been deleted."));
            expect(
                await screen.findByRole("heading", { name: "No accounts yet" }),
            ).toBeInTheDocument();
            expect(localStorage.getItem("lastVisitedAccount:user-1")).toBeNull();
        } finally {
            vi.unstubAllEnvs();
        }
    });

    it.each([
        ["NOT_STARTED", false, true],
        ["ACTION_REQUIRED", false, true],
        ["PENDING_VERIFICATION", false, true],
        ["RESTRICTED", false, true],
        ["COMPLETED", true, true],
        ["NOT_STARTED", false, false],
        ["COMPLETED", true, false],
    ])(
        "uses deletion permission in %s (bank setup %s, can delete %s)",
        async (status, externalAccountRequired, canDelete) => {
            vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
                if (new URL((input as Request).url).pathname.endsWith("/permissions"))
                    return json([
                        "account.onboarding.manage",
                        ...(canDelete ? ["account.settings.manage", "account.delete"] : []),
                    ]);
                const { pathname } = new URL((input as Request).url);
                if (pathname.endsWith("/accounts/account-1")) return json(accounts[0]);
                if (pathname.endsWith("/onboarding"))
                    return json({ status, canOnboard: true, canDelete, externalAccountRequired });
                return json({}, 404);
            });
            mount(
                externalAccountRequired
                    ? "/app/accounts/account-1/external-account"
                    : "/app/accounts/account-1",
            );
            await screen.findByRole("heading", {
                name: externalAccountRequired && canDelete ? "Add a bank account" : "North Studio",
            });
            if (externalAccountRequired && !canDelete) {
                expect(
                    screen.getByText("Ask the account owner to add a bank account for payouts."),
                ).toBeInTheDocument();
                expect(screen.queryByRole("button", { name: "Connect bank account" })).toBeNull();
            } else {
                expect(screen.queryByRole("button", { name: "Profile menu" })).toBeNull();
            }
            if (canDelete) {
                expect(screen.getByRole("button", { name: "Delete account" })).toBeEnabled();
            } else {
                expect(
                    screen.queryByRole("button", { name: "Delete account" }),
                ).not.toBeInTheDocument();
            }
        },
    );

    it("changes theme and language in personal settings", async () => {
        vi.spyOn(globalThis, "fetch").mockImplementation(async (input) =>
            new URL((input as Request).url).pathname.endsWith("/me/invitations")
                ? json([])
                : json({ items: [], page: 1, pageSize: 12, totalItems: 0, totalPages: 0 }),
        );
        mount();

        await userEvent.click(await screen.findByRole("link", { name: "Settings" }));
        expect(await screen.findByRole("heading", { name: "Settings" })).toBeInTheDocument();
        await userEvent.click(screen.getByRole("tab", { name: "Appearance" }));
        expect(screen.getByRole("heading", { name: "Preferences" })).toBeInTheDocument();
        expect(screen.getByRole("heading", { name: "Currency" })).toBeInTheDocument();
        expect(screen.getByText("Language")).toBeInTheDocument();
        expect(screen.getByText("USD")).toBeInTheDocument();

        await userEvent.selectOptions(screen.getByRole("combobox", { name: "Appearance" }), "dark");
        await waitFor(() => expect(document.documentElement.dataset.theme).toBe("dark"));
        expect(localStorage.getItem("theme")).toBe("dark");

        await userEvent.selectOptions(screen.getByRole("combobox", { name: "Language" }), "pl");
        expect(screen.getByRole("heading", { name: "Ustawienia" })).toBeInTheDocument();
        expect(document.documentElement.lang).toBe("pl");
        expect(localStorage.getItem("locale")).toBe("pl");
        expect(screen.getByText("USD")).toBeInTheDocument();

        await userEvent.selectOptions(screen.getByRole("combobox", { name: "Język" }), "en");
        await userEvent.selectOptions(
            screen.getByRole("combobox", { name: "Appearance" }),
            "system",
        );
    });

    it("loads memberships and opens the selected account", async () => {
        const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
            if (new URL((input as Request).url).pathname.endsWith("/permissions")) return json([]);
            const url = new URL((input as Request).url);
            if (url.pathname.endsWith("/accounts/me"))
                return json({
                    items: accounts,
                    page: 1,
                    pageSize: 12,
                    totalItems: 2,
                    totalPages: 1,
                });
            if (url.pathname.endsWith("/accounts/account-2")) return json(accounts[1]);
            if (url.pathname.endsWith("/accounts/account-2/onboarding"))
                return json({ status: "COMPLETED", canOnboard: false, url: null });
            return json({}, 404);
        });
        mount();

        expect(await screen.findByRole("link", { name: "Open North Studio" })).toBeInTheDocument();
        expect(screen.getByText("Sam Test")).toBeInTheDocument();
        expect(screen.getByText("sam@example.com")).toBeInTheDocument();
        const shared = screen.getByRole("link", { name: "Open West Works" });
        expect(screen.getByText("Owner")).toBeInTheDocument();
        expect(fetch).toHaveBeenCalledWith(
            expect.objectContaining({
                url: expect.stringContaining("/accounts/me?page=1&pageSize=12"),
            }),
        );

        await userEvent.click(shared);
        expect(
            await screen.findByRole("heading", { name: "West Works", level: 1 }),
        ).toBeInTheDocument();
        expect(screen.getByText(/^Good (morning|afternoon|evening), Sam$/)).toBeVisible();
        await userEvent.click(screen.getByRole("button", { name: "Switch account" }));
        expect(
            within(screen.getByRole("dialog", { name: "Switch account" })).getByRole("link", {
                name: "All accounts",
            }),
        ).toHaveAttribute("href", "/app/accounts");
    });

    it("opens the mobile sidebar as a dialog and closes it after switching accounts", async ({
        onTestFinished,
    }) => {
        vi.stubGlobal("innerWidth", 390);
        onTestFinished(() => {
            vi.unstubAllGlobals();
        });
        vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
            const pathname = new URL((input as Request).url).pathname;
            if (pathname.endsWith("/permissions")) return json([]);
            if (pathname.endsWith("/onboarding")) return json({ status: "COMPLETED" });
            if (pathname.endsWith("/accounts/me"))
                return json({ items: accounts, totalItems: 2, totalPages: 1 });
            if (pathname.endsWith("/accounts/account-1")) return json(accounts[0]);
            if (pathname.endsWith("/accounts/account-2")) return json(accounts[1]);
            return json({}, 404);
        });
        mount("/app/accounts/account-1");
        const browser = userEvent.setup();
        await screen.findByRole("heading", { name: "North Studio" });
        const toggle = screen.getByRole("button", { name: "Toggle sidebar" });
        expect(toggle).toHaveAttribute("aria-expanded", "false");
        expect(screen.queryByRole("navigation", { name: "Account overview" })).toBeNull();

        await browser.click(toggle);
        const drawer = screen.getByRole("dialog", { name: "Account overview" });
        expect(toggle).toHaveAttribute("aria-controls", drawer.id);
        const close = within(drawer).getByRole("button", { name: "Close sidebar" });
        expect(close).toHaveFocus();
        await browser.click(close);
        expect(toggle).toHaveFocus();

        await browser.click(toggle);
        const switcher = screen.getByRole("button", { name: "Switch account" });
        await browser.click(switcher);
        expect(screen.getByRole("dialog", { name: "Switch account" })).toHaveFocus();
        await browser.keyboard("{Escape}");
        expect(screen.queryByRole("dialog", { name: "Switch account" })).toBeNull();
        expect(switcher).toHaveFocus();
        await browser.click(switcher);
        await browser.click(await screen.findByRole("link", { name: "West Works" }));
        expect(await screen.findByRole("heading", { name: "West Works" })).toBeInTheDocument();
        expect(screen.queryByRole("dialog", { name: "Account overview" })).toBeNull();
    });

    it("loads the sidebar plan only for accounts the user can manage", async () => {
        const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
            const url = new URL((input as Request).url);
            if (url.pathname.endsWith("/accounts/account-1/permissions"))
                return json(["account.subscription.manage"]);
            if (url.pathname.endsWith("/accounts/account-2/permissions")) return json([]);
            if (url.pathname.endsWith("/accounts/me"))
                return json({
                    items: accounts,
                    page: 1,
                    pageSize: 12,
                    totalItems: 2,
                    totalPages: 1,
                });
            if (url.pathname.endsWith("/accounts/account-1")) return json(accounts[0]);
            if (url.pathname.endsWith("/accounts/account-2")) return json(accounts[1]);
            if (url.pathname.endsWith("/accounts/account-1/active-subscription"))
                return json({ name: "PRO+", currentPlanName: "PRO+", status: "ACTIVE" });
            if (url.pathname.endsWith("/onboarding"))
                return json({ status: "COMPLETED", canOnboard: false, url: null });
            return json({}, 404);
        });
        mount("/app/accounts/account-1");

        await screen.findByRole("heading", { name: "North Studio" });
        const switcher = screen.getByRole("button", { name: "Switch account" });
        expect(await within(switcher).findByText("PRO+")).toBeInTheDocument();
        expect(switcher).toHaveAccessibleDescription("North Studio PRO+");
        await userEvent.click(switcher);
        const menu = await screen.findByRole("dialog", { name: "Switch account" });
        await userEvent.click(await within(menu).findByRole("link", { name: "West Works" }));
        expect(await screen.findByRole("heading", { name: "West Works" })).toBeInTheDocument();
        const selected = screen.getByRole("button", { name: "Switch account" });
        expect(selected).toHaveTextContent(/^West Works$/);
        expect(selected).toHaveAccessibleDescription("West Works");
        expect(
            fetch.mock.calls.filter(([input]) =>
                (input as Request).url.endsWith("/active-subscription"),
            ),
        ).toEqual([
            [expect.objectContaining({ url: expect.stringContaining("/accounts/account-1/") })],
        ]);
    });

    it("signs out from the profile menu", async () => {
        const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
            if (new URL((input as Request).url).pathname.endsWith("/permissions")) return json([]);
            const request = input as Request;
            const url = new URL(request.url);
            if (url.pathname.endsWith("/auth/logout")) return new Response(null, { status: 204 });
            if (url.pathname.endsWith("/accounts/account-1")) return json(accounts[0]);
            if (url.pathname.endsWith("/accounts/account-1/onboarding")) {
                return json({ status: "COMPLETED", canOnboard: false, url: null });
            }
            return json({}, 404);
        });
        mount("/app/accounts/account-1");
        const browser = userEvent.setup();
        await screen.findByRole("heading", { name: "North Studio" });
        await browser.click(screen.getByRole("button", { name: "Profile menu" }));
        await browser.click(
            within(screen.getByRole("dialog", { name: "Profile menu" })).getByRole("button", {
                name: "Sign out",
            }),
        );

        expect(await screen.findByRole("heading", { name: "Welcome back" })).toBeInTheDocument();
        expect(fetch).toHaveBeenCalledWith(
            expect.objectContaining({
                method: "POST",
                url: expect.stringContaining("/auth/logout"),
                credentials: "include",
            }),
        );
    });

    it("shows logout errors in the profile menu and keeps the session", async () => {
        vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
            if (new URL((input as Request).url).pathname.endsWith("/permissions")) return json([]);
            const url = new URL((input as Request).url);
            if (url.pathname.endsWith("/auth/logout")) return json({}, 503);
            if (url.pathname.endsWith("/accounts/account-1")) return json(accounts[0]);
            if (url.pathname.endsWith("/accounts/account-1/onboarding")) {
                return json({ status: "COMPLETED", canOnboard: false, url: null });
            }
            return json({}, 404);
        });
        mount("/app/accounts/account-1");
        const browser = userEvent.setup();
        await screen.findByRole("heading", { name: "North Studio" });
        await browser.click(screen.getByRole("button", { name: "Profile menu" }));
        const menu = screen.getByRole("dialog", { name: "Profile menu" });
        await browser.click(within(menu).getByRole("button", { name: "Sign out" }));

        expect(await within(menu).findByRole("alert")).toHaveTextContent("Something went wrong");
        expect(within(menu).getByRole("button", { name: "Sign out" })).toBeEnabled();
        expect(screen.getByRole("heading", { name: "North Studio" })).toBeInTheDocument();
    });

    it("changes theme from the profile menu and returns from user settings", async () => {
        vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
            if (new URL((input as Request).url).pathname.endsWith("/permissions"))
                return json([
                    "account.settings.manage",
                    "account.subscription.manage",
                    "account.delete",
                ]);
            const url = new URL((input as Request).url);
            if (url.pathname.endsWith("/accounts/account-1")) return json(accounts[0]);
            if (url.pathname.endsWith("/accounts/account-1/onboarding")) {
                return json({ status: "COMPLETED", canOnboard: true, url: null });
            }
            if (url.pathname.endsWith("/accounts/me")) {
                return json({
                    items: accounts,
                    page: 1,
                    pageSize: 12,
                    totalItems: 2,
                    totalPages: 1,
                });
            }
            return json({}, 404);
        });
        try {
            mount("/app/accounts/account-1");
            const browser = userEvent.setup();
            await screen.findByRole("heading", { name: "North Studio" });
            await browser.click(screen.getByRole("button", { name: "Profile menu" }));
            const menu = screen.getByRole("dialog", { name: "Profile menu" });
            expect(within(menu).getAllByRole("separator")).toHaveLength(4);
            const themeButton = within(menu).getByRole("button", { name: "Theme" });
            expect(themeButton).toHaveAttribute("aria-expanded", "false");
            expect(within(menu).queryByRole("group", { name: "Theme" })).toBeNull();
            await browser.hover(themeButton);
            const themes = within(menu).getByRole("group", { name: "Theme" });
            expect(within(themes).getByRole("button", { name: "System" })).toHaveAttribute(
                "aria-pressed",
                "true",
            );
            await browser.click(within(themes).getByRole("button", { name: "Dark" }));
            await waitFor(() => expect(document.documentElement.dataset.theme).toBe("dark"));
            await browser.hover(themeButton);
            const selectedDark = within(
                within(menu).getByRole("group", { name: "Theme" }),
            ).getByRole("button", { name: "Dark" });
            expect(selectedDark).toHaveAttribute("aria-pressed", "true");
            expect(selectedDark.querySelector(".lucide-check")).toBeInTheDocument();
            await browser.unhover(themeButton);
            await waitFor(() =>
                expect(within(menu).queryByRole("group", { name: "Theme" })).toBeNull(),
            );
            expect(within(menu).getByRole("link", { name: "Account settings" })).toHaveAttribute(
                "href",
                "/app/accounts/account-1/settings",
            );
            await browser.click(within(menu).getByRole("link", { name: "User settings" }));
            expect(await screen.findByRole("heading", { name: "Settings" })).toBeInTheDocument();
            await browser.click(screen.getByRole("link", { name: "Back" }));
            expect(
                await screen.findByRole("heading", { name: "North Studio" }),
            ).toBeInTheDocument();
            await browser.click(screen.getByRole("button", { name: "Profile menu" }));
            await browser.click(
                within(screen.getByRole("dialog", { name: "Profile menu" })).getByRole("link", {
                    name: "All accounts",
                }),
            );
            expect(
                await screen.findByRole("heading", { name: "All accounts" }),
            ).toBeInTheDocument();
        } finally {
            localStorage.removeItem("theme");
        }
    });

    it("opens account settings from the profile menu and loads Stripe immediately", async () => {
        vi.stubEnv("VITE_STRIPE_PUBLISHABLE_KEY", "pk_test_example");
        await i18n.changeLanguage("en");
        document.documentElement.style.setProperty("--background", "#fafaf9");
        document.documentElement.style.setProperty("--card", "#ffffff");
        document.documentElement.style.setProperty("--border", "#123456");
        document.documentElement.style.setProperty("--ring", "#654321");
        const initialize = vi.mocked(loadConnectAndInitialize);
        const update = vi.fn();
        initialize.mockImplementation(({ fetchClientSecret }) => {
            void fetchClientSecret();
            return { update } as unknown as ReturnType<typeof loadConnectAndInitialize>;
        });
        const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
            if (new URL((input as Request).url).pathname.endsWith("/permissions"))
                return json([
                    "account.settings.manage",
                    "account.subscription.manage",
                    "account.onboarding.manage",
                    "account.delete",
                ]);
            const url = new URL((input as Request).url);
            if (url.pathname.endsWith("/accounts/account-1")) return json(accounts[0]);
            if (url.pathname.endsWith("/onboarding"))
                return json({
                    status: "COMPLETED",
                    canOnboard: true,
                    url: null,
                    externalAccountRequired: false,
                });
            if (url.pathname.endsWith("/accounts/account-1/bank-account-session"))
                return json({ clientSecret: "secret" });
            return json({}, 404);
        });
        try {
            mount("/app/accounts/account-1");
            const browser = userEvent.setup();
            const profile = await screen.findByRole("button", { name: "Profile menu" });
            const navbar = within(screen.getByRole("banner"));
            const sidebar = screen.getByRole("navigation", { name: "Account overview" });
            expect(screen.queryByRole("link", { name: "Manage bank accounts" })).toBeNull();
            await browser.click(profile);
            const menu = screen.getByRole("dialog", { name: "Profile menu" });
            expect(within(menu).getByRole("link", { name: "Subscription" })).toHaveAttribute(
                "href",
                "/app/accounts/account-1/subscription",
            );
            expect(initialize).not.toHaveBeenCalled();
            await browser.keyboard("{Escape}");
            expect(profile).toHaveFocus();
            await browser.click(profile);
            await browser.click(screen.getByRole("link", { name: "Account settings" }));

            expect(await screen.findByRole("heading", { name: "Settings" })).toBeInTheDocument();
            expect(
                await screen.findByRole("region", { name: "Stripe account management" }),
            ).toBeInTheDocument();
            await waitFor(() =>
                expect(fetch).toHaveBeenCalledWith(
                    expect.objectContaining({
                        method: "POST",
                        url: expect.stringContaining(
                            "/accounts/account-1/bank-account-session?manage=true",
                        ),
                    }),
                ),
            );
            expect(initialize).toHaveBeenCalledTimes(1);
            expect(initialize).toHaveBeenCalledWith(
                expect.objectContaining({
                    locale: "en-US",
                    appearance: {
                        variables: expect.objectContaining({
                            colorBackground: "#fafaf9",
                            formBackgroundColor: "#ffffff",
                            colorBorder: "#123456",
                            formHighlightColorBorder: "#654321",
                        }),
                    },
                }),
            );
            expect(screen.queryByRole("button", { name: "Manage bank accounts" })).toBeNull();
            expect(screen.getByRole("navigation", { name: "Account overview" })).toBe(sidebar);
            expect(navbar.getByRole("button", { name: "Profile menu" })).toBe(profile);
            expect(navbar.getByRole("button", { name: "Toggle sidebar" })).toBeInTheDocument();
            expect(navbar.getByText("Settings")).toBeInTheDocument();
            expect(screen.queryByRole("dialog", { name: "Profile menu" })).toBeNull();
            await i18n.changeLanguage("pl");
            await waitFor(() => expect(update).toHaveBeenCalledWith({ locale: "pl-PL" }));
            expect(initialize).toHaveBeenCalledTimes(1);
            document.documentElement.style.setProperty("--background", "#0f0f10");
            document.documentElement.style.setProperty("--card", "#151516");
            document.documentElement.style.setProperty("--border", "#abcdef");
            document.documentElement.dataset.theme = "dark";
            await waitFor(() =>
                expect(update).toHaveBeenCalledWith({
                    appearance: {
                        variables: expect.objectContaining({
                            colorBackground: "#0f0f10",
                            formBackgroundColor: "#151516",
                            colorBorder: "#abcdef",
                        }),
                    },
                }),
            );
        } finally {
            await i18n.changeLanguage("en");
            document.documentElement.style.removeProperty("--background");
            document.documentElement.style.removeProperty("--card");
            document.documentElement.style.removeProperty("--border");
            document.documentElement.style.removeProperty("--ring");
            initialize.mockReset();
            vi.unstubAllEnvs();
        }
    });

    it("guards the bank accounts page from users without account settings permission", async () => {
        vi.stubEnv("VITE_STRIPE_PUBLISHABLE_KEY", "pk_test_example");
        const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
            if (new URL((input as Request).url).pathname.endsWith("/permissions")) return json([]);
            const url = new URL((input as Request).url);
            if (url.pathname.endsWith("/accounts/account-1")) return json(accounts[0]);
            if (url.pathname.endsWith("/accounts/account-1/onboarding")) {
                return json({ status: "COMPLETED", canOnboard: false, url: null });
            }
            return json({}, 404);
        });
        try {
            mount("/app/accounts/account-1/bank-accounts");
            await waitFor(() => {
                expect(screen.getByRole("heading", { name: "North Studio" })).toBeInTheDocument();
                expect(
                    screen.getByRole("navigation", { name: "Account overview" }),
                ).toBeInTheDocument();
            });
            expect(fetch).not.toHaveBeenCalledWith(
                expect.objectContaining({ url: expect.stringContaining("/bank-account-session") }),
            );
            expect(fetch).not.toHaveBeenCalledWith(
                expect.objectContaining({ url: expect.stringContaining("/linked-bank-accounts") }),
            );
        } finally {
            vi.unstubAllEnvs();
        }
    });

    it("lists connected banks alongside the attached payout banks", async () => {
        vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
            const url = new URL((input as Request).url);
            if (url.pathname.endsWith("/permissions")) return json(["account.settings.manage"]);
            if (url.pathname.endsWith("/accounts/account-1")) return json(accounts[0]);
            if (url.pathname.endsWith("/onboarding")) return json({ status: "COMPLETED" });
            if (url.pathname.endsWith("/linked-bank-accounts")) {
                return json([
                    {
                        id: "fca_payout",
                        institutionName: "StripeBank",
                        displayName: "Checking",
                        last4: "1116",
                        status: "active",
                    },
                    {
                        id: "fca_linked",
                        institutionName: "StripeBank",
                        displayName: "Savings",
                        last4: "6789",
                        status: "active",
                    },
                ]);
            }
            if (
                url.pathname.endsWith("/external-accounts") &&
                url.searchParams.get("current") === "true"
            ) {
                return json({
                    items: [
                        {
                            id: "ba_payout",
                            bankName: "Stripe Test Bank",
                            last4: "1116",
                            currency: "usd",
                            isDefault: true,
                        },
                    ],
                });
            }
            return json({}, 404);
        });
        mount("/app/accounts/account-1");

        await userEvent.click(await screen.findByRole("link", { name: "Bank accounts" }));
        const linked = within(await screen.findByRole("list", { name: "Linked bank accounts" }));
        expect(linked.getByText("Checking •••• 1116")).toBeInTheDocument();
        expect(linked.getByText("Savings •••• 6789")).toBeInTheDocument();

        const payout = within(await screen.findByRole("list", { name: "Payout bank accounts" }));
        expect(payout.getByText("•••• 1116 · USD")).toBeInTheDocument();
        expect(payout.getByText("Default for payouts")).toBeInTheDocument();
        expect(payout.queryByText(/6789/)).toBeNull();
    });

    it("attaches a confirmed bank before leaving setup", async () => {
        vi.stubEnv("VITE_STRIPE_PUBLISHABLE_KEY", "pk_test_example");
        const collect = vi
            .fn()
            .mockResolvedValueOnce({
                error: { message: "Bank linking is unavailable for this account." },
            })
            .mockResolvedValueOnce({ setupIntent: { status: "requires_payment_method" } })
            .mockResolvedValueOnce({
                setupIntent: { id: "seti_test", status: "requires_confirmation" },
            });
        vi.mocked(loadStripe).mockResolvedValue({
            collectBankAccountForSetup: collect,
            confirmUsBankAccountSetup: vi.fn().mockResolvedValue({
                setupIntent: { id: "seti_test", status: "succeeded" },
            }),
        } as unknown as Awaited<ReturnType<typeof loadStripe>>);
        let externalAccountRequired = true;
        vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
            if (new URL((input as Request).url).pathname.endsWith("/permissions"))
                return json(["account.settings.manage", "account.onboarding.manage"]);
            const url = new URL((input as Request).url);
            if (url.pathname.endsWith("/accounts/account-1")) return json(accounts[0]);
            if (url.pathname.endsWith("/onboarding"))
                return json({
                    status: "COMPLETED",
                    canOnboard: true,
                    url: null,
                    externalAccountRequired,
                });
            if (url.pathname.endsWith("/payout-bank-setup"))
                return json({ clientSecret: "secret", name: "Test Company" });
            if (url.pathname.endsWith("/payout-bank-setup/seti_test/complete")) {
                externalAccountRequired = false;
                return json({});
            }
            return json({}, 404);
        });
        try {
            mount("/app/accounts/account-1");
            const button = await screen.findByRole("button", { name: "Connect bank account" });
            await userEvent.click(button);
            expect(await screen.findByRole("alert")).toHaveTextContent(
                "Connecting bank — Bank linking is unavailable for this account.",
            );
            await userEvent.click(screen.getByRole("button", { name: "Try again" }));
            await waitFor(() => expect(button).toBeEnabled());
            expect(externalAccountRequired).toBe(true);
            await userEvent.click(button);
            await waitFor(() =>
                expect(screen.getByRole("button", { name: "Profile menu" })).toBeInTheDocument(),
            );
        } finally {
            vi.unstubAllEnvs();
        }
    });

    it("searches all memberships through the server and paginates results", async () => {
        const requests: string[] = [];
        vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
            if (new URL((input as Request).url).pathname.endsWith("/permissions")) return json([]);
            const url = new URL((input as Request).url);
            requests.push(url.search);
            const search = url.searchParams.get("search");
            const page = Number(url.searchParams.get("page"));
            if (search === "West")
                return json({
                    items: [accounts[1]],
                    page: 1,
                    pageSize: 12,
                    totalItems: 1,
                    totalPages: 1,
                });
            return json({
                items: [accounts[page - 1]],
                page,
                pageSize: 12,
                totalItems: 13,
                totalPages: 2,
            });
        });
        mount();
        const browser = userEvent.setup();

        await screen.findByRole("link", { name: "Open North Studio" });
        await browser.click(screen.getByRole("button", { name: "Next" }));
        expect(await screen.findByRole("link", { name: "Open West Works" })).toBeInTheDocument();
        expect(requests.some((query) => query.includes("page=2"))).toBe(true);

        await browser.type(screen.getByRole("searchbox", { name: "Search accounts" }), "West");
        await waitFor(() =>
            expect(
                requests.some((query) => query.includes("search=West") && query.includes("page=1")),
            ).toBe(true),
        );
        await waitFor(() =>
            expect(
                screen.queryByRole("navigation", { name: "Account pages" }),
            ).not.toBeInTheDocument(),
        );
    });

    it("shows an empty state when the user has no accounts", async () => {
        vi.spyOn(globalThis, "fetch").mockImplementation(async (input) =>
            new URL((input as Request).url).pathname.endsWith("/me/invitations")
                ? json([])
                : json({ items: [], page: 1, pageSize: 12, totalItems: 0, totalPages: 0 }),
        );
        mount();
        expect(await screen.findByRole("heading", { name: "No accounts yet" })).toBeInTheDocument();
    });
});
