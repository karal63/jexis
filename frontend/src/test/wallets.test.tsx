import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import App from "@/app/App";
import { createAppStore } from "@/app/store";
import { sessionReceived } from "@/features/auth/model/sessionSlice";
import { formatWalletBalance } from "@/features/wallets/walletBalance";
import type { Wallet } from "@/features/wallets/walletsApi";

const account = "/accounts/acme";
const wallets = account + "/wallets";
const directory = "/app" + wallets;
const view = ["account.wallets.view"];
const manage = [...view, "account.wallets.manage"];
const wallet: Wallet = {
    id: "w1",
    name: "Operations",
    currency: "USD",
    availableBalance: 12345,
    createdAt: "2026-01-01T10:00:00",
    updatedAt: "2026-02-01T10:00:00",
};

function page<T>(items: T[], page = 1, totalPages = 1) {
    return Response.json({
        items,
        page,
        pageSize: 20,
        totalPages,
        totalItems: totalPages > 1 ? 21 : items.length,
    });
}

function mount(
    path: string,
    permissions: string[],
    handle: (request: Request, url: URL) => Response | undefined | Promise<Response | undefined>,
) {
    const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
        const request = input as Request;
        const url = new URL(request.url);
        url.pathname = url.pathname.replace(/^\/api(?=\/)/, "");
        if (url.pathname === account + "/permissions") return Response.json(permissions);
        if (url.pathname === account + "/onboarding") return Response.json({ status: "COMPLETED" });
        if (url.pathname === account)
            return Response.json({ id: "acme", firstName: "Acme", owner: { id: "owner" } });
        return (await handle(request, url)) ?? Response.json({}, { status: 404 });
    });
    const store = createAppStore();
    store.dispatch(
        sessionReceived({
            id: "owner",
            firstName: "Sam",
            lastName: "Smith",
            email: "sam@example.com",
            roles: ["USER"],
            phoneNumber: null,
            isActivated: true,
            createdAt: "",
            updatedAt: "",
        }),
    );
    render(
        <Provider store={store}>
            <MemoryRouter initialEntries={[path]}>
                <App />
            </MemoryRouter>
        </Provider>,
    );
    return fetch;
}

describe("account wallets", () => {
    it.each(["", "/w1"])("guards direct access to wallet route %s", async (suffix) => {
        const fetch = mount(directory + suffix, [], () => undefined);
        await screen.findByRole("heading", { name: "Acme" });
        expect(screen.queryByRole("link", { name: "Wallets" })).not.toBeInTheDocument();
        expect(
            fetch.mock.calls.some(([request]) => (request as Request).url.includes(wallets)),
        ).toBe(false);
    });

    it("lists account wallets for admins, keeps list state on return, and hides management actions", async () => {
        const user = userEvent.setup();
        const queries: URL[] = [];
        mount("/app" + account, view, (_request, url) => {
            if (url.pathname === wallets) {
                queries.push(url);
                return page([wallet], Number(url.searchParams.get("page")), 2);
            }
            if (url.pathname === wallets + "/w1") return Response.json(wallet);
        });

        await user.click(await screen.findByRole("link", { name: "Wallets" }));
        const table = await screen.findByRole("table", { name: "Wallets" });
        expect(await within(table).findByText("$123.45")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Create wallet" })).not.toBeInTheDocument();

        await user.type(screen.getByRole("searchbox"), "Operations");
        await waitFor(() => expect(queries.at(-1)?.searchParams.get("search")).toBe("Operations"));
        await user.click(within(table).getByRole("button", { name: "Available balance" }));
        await waitFor(() => expect(queries.at(-1)?.searchParams.get("sortBy")).toBe("balance"));
        await waitFor(() => expect(screen.getByRole("button", { name: "Next" })).toBeEnabled());
        await user.click(screen.getByRole("button", { name: "Next" }));
        await waitFor(() => expect(queries.at(-1)?.searchParams.get("page")).toBe("2"));

        await user.click(await screen.findByRole("link", { name: "Operations" }));
        await screen.findByRole("heading", { name: "Operations" });
        expect(screen.queryByRole("button", { name: "Rename wallet" })).not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Close wallet" })).not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Withdraw money" })).not.toBeInTheDocument();
        expect(screen.queryByRole("table", { name: "Cardholders" })).not.toBeInTheDocument();
        await user.click(screen.getByRole("link", { name: "Back to wallets" }));
        expect(await screen.findByRole("searchbox")).toHaveValue("Operations");
        await waitFor(() => expect(screen.getByRole("button", { name: "Previous" })).toBeEnabled());
        expect(queries.at(-1)?.searchParams.get("page")).toBe("2");
    });

    it("lets a viewer hide the balance and copy the wallet ID", async () => {
        const user = userEvent.setup();
        mount(directory + "/w1", view, (_request, url) => {
            if (url.pathname === wallets + "/w1") return Response.json(wallet);
            if (url.pathname === account + "/transactions") return page([]);
        });

        await screen.findByText("$123.45");
        expect(screen.queryByRole("button", { name: "Actions" })).not.toBeInTheDocument();
        await user.click(screen.getByRole("button", { name: "Hide balance" }));
        expect(screen.queryByText("$123.45")).not.toBeInTheDocument();
        await user.click(screen.getByRole("button", { name: "Copy wallet ID" }));
        expect(await navigator.clipboard.readText()).toBe(wallet.id);
        await user.click(screen.getByRole("button", { name: "Show balance" }));
        expect(screen.getByText("$123.45")).toBeInTheDocument();
    });

    it("loads uncached instructions on demand, masks and copies the full account number, and opens history", async () => {
        const user = userEvent.setup();
        const lookups: Request[] = [];
        mount(directory + "/w1", manage, (request, url) => {
            if (url.pathname === wallets + "/w1") return Response.json(wallet);
            if (url.pathname === account + "/transactions") return page([]);
            if (url.pathname === wallets + "/w1/deposit-details") {
                lookups.push(request);
                return Response.json({
                    status: "ACTIVE",
                    testMode: true,
                    currency: "USD",
                    accountHolderName: "Acme Ltd",
                    bankName: "Example Bank",
                    routingNumber: "011000001",
                    accountNumber: "0012345678",
                    supportedNetworks: ["ach"],
                });
            }
        });
        const add = await screen.findByRole("button", { name: "Add money" });
        expect(lookups).toHaveLength(0);
        await user.click(add);
        const dialog = within(await screen.findByRole("dialog", { name: "Add money" }));
        await dialog.findByText("Acme Ltd");
        expect(lookups[0].method).toBe("GET");
        expect(lookups[0].cache).toBe("no-store");
        expect(dialog.getByText("Example Bank")).toBeInTheDocument();
        expect(dialog.getByText(/Do not send real money/)).toBeInTheDocument();
        expect(dialog.getByText("ACH")).toBeInTheDocument();
        expect(dialog.queryByText("Domestic wire")).toBeNull();
        expect(dialog.getByText("011000001")).toBeInTheDocument();
        expect(dialog.getByText("•••• 5678")).toBeInTheDocument();
        expect(dialog.queryByText("0012345678")).toBeNull();
        await user.click(dialog.getByRole("button", { name: /copy account number/i }));
        expect(await navigator.clipboard.readText()).toBe("0012345678");
        await user.click(dialog.getByRole("button", { name: "Reveal account number" }));
        expect(dialog.getByText("0012345678")).toBeInTheDocument();
        await user.click(dialog.getByRole("button", { name: "Close" }));
        expect(screen.queryByText("0012345678")).toBeNull();
        await user.click(add);
        await screen.findByText("•••• 5678");
        expect(lookups).toHaveLength(2);
        await user.click(screen.getByRole("button", { name: "View funding history" }));
        expect(screen.queryByRole("dialog")).toBeNull();
        expect(await screen.findByText("No matching deposits.")).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Funding" })).toHaveAttribute(
            "aria-current",
            "page",
        );
    });

    it("retries deposit lookups and never exposes details while pending or unavailable", async () => {
        const user = userEvent.setup();
        let calls = 0;
        mount(directory + "/w1", manage, (_request, url) => {
            if (url.pathname === wallets + "/w1") return Response.json(wallet);
            if (url.pathname === account + "/transactions") return page([]);
            if (url.pathname === wallets + "/w1/deposit-details") {
                calls++;
                if (calls === 1) return Response.json({}, { status: 502 });
                return Response.json({ status: calls === 2 ? "PENDING" : "UNAVAILABLE" });
            }
        });
        await user.click(await screen.findByRole("button", { name: "Add money" }));
        const dialog = within(await screen.findByRole("dialog"));
        expect(await dialog.findByRole("alert")).toHaveTextContent(
            "Could not load deposit instructions",
        );
        await user.click(dialog.getByRole("button", { name: "Try again" }));
        await dialog.findByText(/being activated/);
        expect(dialog.queryByText("Account number")).toBeNull();
        await user.click(dialog.getByRole("button", { name: "Try again" }));
        await dialog.findByText(/cannot receive bank deposits/);
        expect(dialog.queryByRole("button", { name: /copy/i })).toBeNull();
    });

    it("keeps funding scoped to wallet credits and preserves separate transaction filters for viewers", async () => {
        const user = userEvent.setup();
        const queries: URL[] = [];
        const fetch = mount(
            directory + "/w1?transactions.type=OUTBOUND_TRANSFER&funding.direction=DEBIT",
            view,
            (_request, url) => {
                if (url.pathname === wallets + "/w1") return Response.json(wallet);
                if (url.pathname === account + "/transactions") {
                    queries.push(url);
                    if (url.searchParams.get("type") !== "INBOUND_TRANSFER") return page([]);
                    const row = {
                        id: "tx1",
                        type: "INBOUND_TRANSFER",
                        direction: "CREDIT",
                        status: "COMPLETED",
                        bankName: "Sender Bank",
                        bankAccountLast4: "0987",
                        paymentMethod: "DOMESTIC_WIRE",
                        amount: "25000",
                        currency: "usd",
                        createdAt: wallet.createdAt,
                        wallet,
                    };
                    const failed = {
                        ...row,
                        id: "tx2",
                        status: "FAILED",
                        paymentMethod: "ACH",
                        amount: "1000",
                        bankName: null,
                        bankAccountLast4: null,
                    };
                    return page(url.searchParams.has("status") ? [failed] : [row, failed]);
                }
            },
        );
        await user.click(await screen.findByRole("link", { name: "Funding" }));
        expect(screen.queryByRole("button", { name: "Add money" })).toBeNull();
        const table = within(await screen.findByRole("table", { name: "Funding" }));
        expect(await table.findByRole("link", { name: /Sender Bank.*0987/ })).toHaveAttribute(
            "href",
            "/app/accounts/acme/transactions/tx1",
        );
        expect(table.getByText("Domestic wire")).toBeInTheDocument();
        expect(table.getByText("+$250.00")).toBeInTheDocument();
        expect(table.getByText("$10.00")).toBeInTheDocument();
        expect(table.getByText("Failed")).toBeInTheDocument();
        expect(screen.queryByRole("combobox", { name: "Type" })).toBeNull();
        await user.selectOptions(screen.getByRole("combobox", { name: "Status" }), "FAILED");
        await waitFor(() =>
            expect(Object.fromEntries(queries.at(-1)!.searchParams)).toMatchObject({
                walletId: "w1",
                type: "INBOUND_TRANSFER",
                direction: "CREDIT",
                status: "FAILED",
            }),
        );
        await user.click(
            within(screen.getByRole("navigation", { name: "Wallet activity" })).getByRole("link", {
                name: "Transactions",
            }),
        );
        await waitFor(() =>
            expect(queries.at(-1)?.searchParams.get("type")).toBe("OUTBOUND_TRANSFER"),
        );
        expect(queries.at(-1)?.searchParams.has("status")).toBe(false);
        expect(
            fetch.mock.calls.some(([request]) =>
                (request as Request).url.endsWith("/deposit-details"),
            ),
        ).toBe(false);
    });

    it("keeps the wallet and active filters when sorting from the compact controls", async () => {
        const user = userEvent.setup();
        const queries: URL[] = [];
        mount(directory + "/w1?transactions.status=COMPLETED", view, (_request, url) => {
            if (url.pathname === wallets + "/w1") return Response.json(wallet);
            if (url.pathname === account + "/transactions") {
                queries.push(url);
                return page([]);
            }
        });

        const filters = await screen.findByRole("button", { name: /Filters/ });
        expect(filters).toHaveTextContent("(1)");
        await user.click(filters);
        expect(filters).toHaveAttribute("aria-expanded", "true");
        await user.selectOptions(screen.getByRole("combobox", { name: "Sort by" }), "type:asc");
        await waitFor(() =>
            expect(Object.fromEntries(queries.at(-1)!.searchParams)).toMatchObject({
                walletId: wallet.id,
                status: "COMPLETED",
                sortBy: "type",
                sortDirection: "asc",
            }),
        );
        await user.click(screen.getByRole("button", { name: "Clear filters" }));
        await waitFor(() => expect(queries.at(-1)?.searchParams.has("status")).toBe(false));
    });

    it("creates a named USD wallet, opens its details, and supports renaming and closing", async () => {
        const user = userEvent.setup();
        const mutations: unknown[] = [];
        let current: Wallet | undefined;
        mount(directory, manage, async (request, url) => {
            if (url.pathname === wallets) return page(current ? [current] : []);
            if (url.pathname === wallets + "/w1" && current) return Response.json(current);
            if (url.pathname === "/wallets/create-treasury-account") {
                const body = await request.json();
                mutations.push([request.method, body]);
                current = { ...wallet, name: body.name, availableBalance: 0 };
                return Response.json(current);
            }
            if (url.pathname === wallets + "/w1/edit") {
                const body = await request.json();
                mutations.push([request.method, body]);
                current = { ...wallet, name: body.name };
                return Response.json(current);
            }
            if (url.pathname === wallets + "/w1/close") {
                mutations.push(request.method);
                current = undefined;
                return new Response("Wallet has been closed", {
                    headers: { "Content-Type": "text/plain" },
                });
            }
            return Response.json({}, { status: 404 });
        });

        await user.click(await screen.findByRole("button", { name: "Create wallet" }));
        const creation = within(screen.getByRole("dialog", { name: "Create wallet" }));
        const create = creation.getByRole("button", { name: "Create wallet" });
        expect(create).toBeDisabled();
        await user.type(creation.getByRole("textbox", { name: "Wallet name" }), "  Operations  ");
        await user.click(create);
        await screen.findByRole("heading", { name: "Operations" });
        expect(screen.getByText("$0.00")).toBeInTheDocument();

        await user.click(screen.getByRole("button", { name: "Rename wallet" }));
        const renaming = within(screen.getByRole("dialog", { name: "Rename wallet" }));
        const input = renaming.getByRole("textbox", { name: "Wallet name" });
        await user.clear(input);
        await user.type(input, "Finance");
        await user.click(renaming.getByRole("button", { name: "Save name" }));
        await screen.findByRole("heading", { name: "Finance" });

        await user.click(screen.getByRole("button", { name: "Actions" }));
        await user.click(await screen.findByRole("menuitem", { name: "Close wallet" }));
        const closing = within(screen.getByRole("alertdialog", { name: "Close wallet" }));
        await user.click(closing.getByRole("button", { name: "Close wallet" }));
        await screen.findByText("No wallets found.");
        expect(mutations).toEqual([
            ["POST", { accountId: "acme", name: "Operations" }],
            ["PATCH", { name: "Finance" }],
            "POST",
        ]);
    });

    it("keeps the creation form open with the server's entitlement error", async () => {
        const user = userEvent.setup();
        mount(directory, manage, (_request, url) => {
            if (url.pathname === wallets) return page([]);
            if (url.pathname === "/wallets/create-treasury-account") {
                return Response.json({ code: "LIMIT_EXCEEDED" }, { status: 409 });
            }
        });

        await user.click(await screen.findByRole("button", { name: "Create wallet" }));
        const dialog = within(screen.getByRole("dialog", { name: "Create wallet" }));
        const name = dialog.getByRole("textbox", { name: "Wallet name" });
        await user.type(name, "Operations");
        await user.click(dialog.getByRole("button", { name: "Create wallet" }));
        expect(await dialog.findByRole("alert")).toHaveTextContent(
            "Your account has reached its resource limit.",
        );
        expect(name).toHaveValue("Operations");
    });

    it.each(["Reserve", ""])("retries a withdrawal with description %j", async (description) => {
        const user = userEvent.setup();
        const requests: { body: unknown; key: string | null }[] = [];
        mount(directory + "/w1", manage, async (request, url) => {
            if (url.pathname === wallets + "/w1") {
                return Response.json({
                    ...wallet,
                    availableBalance: requests.length > 1 ? 11095 : 12345,
                });
            }
            if (url.pathname === account + "/transactions") return page([]);
            if (url.pathname === account + "/external-accounts") {
                expect(url.searchParams.get("current")).toBe("true");
                return page([
                    {
                        id: "cad-bank",
                        bankName: "Canada Bank",
                        last4: "0101",
                        country: "CA",
                        currency: "cad",
                    },
                    {
                        id: "usd-bank",
                        bankName: "Operations Bank",
                        last4: "4321",
                        country: "US",
                        currency: "usd",
                    },
                ]);
            }
            if (url.pathname === "/wallets/w1/create-outbound-transfer") {
                requests.push({
                    key: request.headers.get("Idempotency-Key"),
                    body: await request.json(),
                });
                if (requests.length === 1) return Response.json({}, { status: 503 });
                return new Response("Outbound transfer has been created");
            }
        });

        await user.click(await screen.findByRole("button", { name: "Withdraw money" }));
        const dialog = within(screen.getByRole("dialog", { name: "Withdraw money" }));
        const destination = dialog.getByRole("combobox", { name: "Linked bank account" });
        await dialog.findByRole("option", { name: /Operations Bank.*4321/ });
        expect(dialog.queryByRole("option", { name: /Canada Bank/ })).not.toBeInTheDocument();
        await user.selectOptions(destination, "usd-bank");
        const amount = dialog.getByRole("textbox", { name: "Amount (USD)" });
        await user.type(amount, "124.00");
        const note = dialog.getByRole("textbox", { name: "Description (optional)" });
        if (description) await user.type(note, description);
        expect(dialog.getByRole("button", { name: "Confirm withdrawal" })).toBeDisabled();
        await user.clear(amount);
        await user.type(amount, "12,50");
        await user.click(dialog.getByRole("button", { name: "Confirm withdrawal" }));

        await dialog.findByRole("button", { name: "Retry withdrawal" });
        await user.click(dialog.getByRole("button", { name: "Close" }));
        await user.click(screen.getByRole("button", { name: "Withdraw money" }));
        const reopened = within(screen.getByRole("dialog", { name: "Withdraw money" }));
        expect(reopened.getByText("$12.50")).toBeInTheDocument();
        await user.click(reopened.getByRole("button", { name: "Retry withdrawal" }));

        expect(await screen.findByText("Withdrawal submitted.")).toBeInTheDocument();
        expect(await screen.findByText("$110.95")).toBeInTheDocument();
        expect(requests).toEqual([
            {
                key: expect.stringMatching(/^[0-9a-f-]{36}$/i),
                body: {
                    externalAccountId: "usd-bank",
                    amount: 1250,
                    currency: "USD",
                    ...(description ? { description } : {}),
                },
            },
            requests[0],
        ]);
    });

    it("refreshes the linked bank choices when the withdrawal form is reopened", async () => {
        const user = userEvent.setup();
        let last4 = "6789";
        mount(directory + "/w1", manage, (_request, url) => {
            if (url.pathname === wallets + "/w1") return Response.json(wallet);
            if (url.pathname === account + "/transactions") return page([]);
            if (
                url.pathname === account + "/external-accounts" &&
                url.searchParams.get("current") === "true"
            ) {
                return page([
                    {
                        id: `bank-${last4}`,
                        bankName: "Stripe Test Bank",
                        last4,
                        country: "US",
                        currency: "usd",
                    },
                ]);
            }
        });

        await user.click(await screen.findByRole("button", { name: "Withdraw money" }));
        const initial = within(screen.getByRole("dialog", { name: "Withdraw money" }));
        await initial.findByRole("option", { name: /6789/ });
        await user.click(initial.getByRole("button", { name: "Cancel" }));

        last4 = "5559";
        await user.click(screen.getByRole("button", { name: "Withdraw money" }));
        const reopened = within(screen.getByRole("dialog", { name: "Withdraw money" }));
        await reopened.findByRole("option", { name: /5559/ });
        expect(reopened.queryByRole("option", { name: /6789/ })).not.toBeInTheDocument();
    });

    it("formats minor units exactly for safe integer balances", () => {
        expect(
            formatWalletBalance({ ...wallet, availableBalance: Number.MAX_SAFE_INTEGER }, "en-US"),
        ).toBe("$90,071,992,547,409.91");
        expect(formatWalletBalance({ ...wallet, availableBalance: -5 }, "en-US")).toBe("-$0.05");
        expect(
            formatWalletBalance(
                { ...wallet, availableBalance: Number.MAX_SAFE_INTEGER + 1 },
                "en-US",
            ),
        ).toBe("—");
    });
});
