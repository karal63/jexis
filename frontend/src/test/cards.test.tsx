import { loadStripe } from "@stripe/stripe-js/pure";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "@/app/App";
import { createAppStore } from "@/app/store";
import { sessionReceived } from "@/features/auth/model/sessionSlice";
import type { Card } from "@/features/cards/cardsApi";

vi.mock("@stripe/stripe-js/pure", () => ({ loadStripe: vi.fn() }));

const account = "/accounts/acme";
const cards = account + "/cards";
const directory = "/app" + cards;
const myCards = account + "/my-cards";
const card: Card = {
    id: "c1",
    last4: "4242",
    status: "active",
    type: "virtual",
    brand: "Visa",
    currency: "usd",
    createdAt: "2026-01-01T00:00:00",
    expYear: 2030,
    cardHolder: {
        id: "holder",
        name: "Acme Cardholder",
        account: { connectAccountId: "acct_acme" },
    },
    treasuryAccount: { id: "wallet", name: "Operations" },
    user: { id: "admin", firstName: "Sam", lastName: "Smith", email: "sam@example.com" },
    spendingLimits: null,
    pendingReplacementReason: null,
    replacementCardId: null,
};
const replacement = { ...card, id: "c2", last4: "6789" };

function json(body: unknown, status = 200) {
    return Response.json(body, { status });
}

function page(items: unknown[]) {
    return json({ items, page: 1, pageSize: 20, totalPages: 1, totalItems: items.length });
}

function mount(
    path: string,
    handle: (request: Request, url: URL) => Response | Promise<Response> | undefined,
    allowed = true,
) {
    const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
        const request = input as Request;
        const url = new URL(request.url);
        url.pathname = url.pathname.replace(/^\/api(?=\/)/, "");
        if (url.pathname === account + "/permissions") {
            return json(
                allowed
                    ? ["account.cards.manage", "account.cardholders.manage", "account.wallets.view"]
                    : [],
            );
        }
        if (url.pathname === account + "/onboarding") return json({ status: "COMPLETED" });
        if (url.pathname === account)
            return json({ id: "acme", firstName: "Acme", owner: { id: "owner" } });
        return (await handle(request, url)) ?? json({}, 404);
    });
    const store = createAppStore();
    store.dispatch(
        sessionReceived({
            ...card.user,
            roles: ["USER"],
            phoneNumber: null,
            isActivated: true,
            createdAt: "",
            updatedAt: "",
        }),
    );
    const router = createMemoryRouter([{ path: "*", element: <App /> }], {
        initialEntries: [path],
    });
    render(
        <Provider store={store}>
            <RouterProvider router={router} />
        </Provider>,
    );
    return { fetch, store, router };
}

afterEach(() => {
    vi.unstubAllEnvs();
    vi.mocked(loadStripe).mockReset();
});

describe("account cards", () => {
    it("groups the masked card with its holder and wallet and keeps deleted records as text", async () => {
        mount(directory + "/c1", (_request, url) => {
            if (url.pathname === cards + "/c1")
                return json({ ...card, walletDeleted: true, cardholderDeleted: true });
        });

        const heading = await screen.findByRole("heading", { name: "Card ending in 4242" });
        expect(within(heading.closest("header")!).getByText("Active")).toBeVisible();
        expect(screen.getByText("•••• •••• ••••")).toBeVisible();
        expect(screen.getByText("Virtual")).toBeVisible();
        expect(screen.getByText("2030")).toBeVisible();
        expect(screen.getByText("USD")).toBeVisible();
        expect(screen.getByText("Visa")).toBeVisible();
        expect(screen.getByText("Assigned to Sam Smith")).toBeVisible();
        expect(screen.getByText("Acme Cardholder")).toBeVisible();
        expect(screen.getByText("Operations")).toBeVisible();
        expect(screen.queryByRole("link", { name: /Acme Cardholder|Operations/ })).toBeNull();
        expect(loadStripe).not.toHaveBeenCalled();
    });

    it("adds a limit directly from the empty state without changing the card status", async () => {
        const user = userEvent.setup();
        const edit = vi.fn();
        let current = { ...card, cardHolder: { ...card.cardHolder, user: card.user } };
        mount(directory + "/c1", async (request, url) => {
            if (url.pathname === cards + "/c1") return json(current);
            if (url.pathname === "/cards/c1/edit") {
                const body = await request.json();
                edit(body);
                current = { ...current, ...body };
                return json(current);
            }
            return json({}, 404);
        });

        const limits = within(await screen.findByRole("region", { name: "Spending limits" }));
        expect(screen.getByRole("link", { name: "Sam Smith" })).toBeVisible();
        expect(screen.queryByText(/Assigned to Sam Smith/)).toBeNull();
        await user.click(limits.getByRole("button", { name: "Add limit" }));
        const editor = within(await screen.findByRole("dialog", { name: "Edit limits" }));
        expect(editor.queryByRole("combobox", { name: "Status" })).toBeNull();
        await user.type(editor.getByRole("textbox", { name: "Amount (USD)" }), "25");
        await user.click(editor.getByRole("button", { name: "Save changes" }));
        expect(await limits.findByText("$25.00")).toBeVisible();
        expect(edit).toHaveBeenCalledWith({
            spendingLimits: [{ amount: 2500, interval: "per_authorization" }],
        });
        await user.click(limits.getByRole("button", { name: "Edit limits" }));
        expect(await screen.findByRole("textbox", { name: "Amount (USD)" })).toHaveValue("25");
    });

    it("shows usage, pending spend, resets, and overages for accumulated limits", async () => {
        const spendingLimits = [
            { interval: "monthly", amount: 100_000 },
            { interval: "weekly", amount: 10_000 },
            { interval: "per_authorization", amount: 25_000 },
        ];
        mount(directory + "/c1", (_request, url) => {
            if (url.pathname === cards + "/c1") return json({ ...card, spendingLimits });
            if (url.pathname === cards + "/c1/spending-limit-usage") {
                return json([
                    {
                        ...spendingLimits[0],
                        postedAmount: 52_000,
                        pendingAmount: 12_000,
                        resetsAt: "2027-01-01T00:00:00Z",
                    },
                    {
                        ...spendingLimits[1],
                        postedAmount: 11_000,
                        pendingAmount: 0,
                        resetsAt: "2026-12-13T00:00:00Z",
                    },
                    {
                        ...spendingLimits[2],
                        postedAmount: null,
                        pendingAmount: null,
                        resetsAt: null,
                    },
                ]);
            }
        });

        const limits = within(await screen.findByRole("region", { name: "Spending limits" }));
        const monthly = await limits.findByRole("progressbar", { name: "Monthly" });
        expect(monthly).toHaveAttribute("aria-valuenow", "64");
        expect(monthly).toHaveAttribute("aria-valuetext", "$640.00 of $1,000.00 used");
        expect(limits.getByText("$360.00 estimated remaining")).toBeInTheDocument();
        expect(limits.getByText("Includes $120.00 pending")).toBeInTheDocument();
        expect(limits.getByText(/^Resets Jan 1, 2027.*UTC$/)).toBeInTheDocument();
        expect(limits.getByRole("progressbar", { name: "Weekly" })).toHaveAttribute(
            "aria-valuenow",
            "100",
        );
        expect(limits.getByText("$10.00 over the limit")).toBeInTheDocument();
        expect(limits.getByText("$250.00")).toBeInTheDocument();
        expect(
            limits.queryByRole("progressbar", { name: "Per authorization" }),
        ).not.toBeInTheDocument();
    });

    it.each(["", "/c1", "/c1/transactions", "/c1/authorizations"])(
        "guards the card route %s",
        async (suffix) => {
            const { fetch } = mount(directory + suffix, () => undefined, false);
            await screen.findByRole("heading", { name: "Acme" });
            expect(screen.queryByRole("link", { name: "Cards" })).not.toBeInTheDocument();
            expect(
                fetch.mock.calls.some(([request]) => (request as Request).url.includes(cards)),
            ).toBe(false);
        },
    );

    it("previews the newest cards in the cardholder’s wallet and returns to the overview", async () => {
        const user = userEvent.setup();
        const holder = {
            ...card.cardHolder,
            user: card.user,
            member: { id: "m1", effectiveDisplayName: "Sam at Acme" },
            status: "active",
            billingCountry: "US",
            createdAt: card.createdAt,
        };
        const path = "/app" + account + "/cardholders/holder";
        const queries: URL[] = [];
        mount(path + "?walletId=wallet&status=inactive", (_request, url) => {
            if (url.pathname === account + "/card-holders/holder") return json(holder);
            if (url.pathname === cards) {
                queries.push(url);
                return page([card]);
            }
            if (url.pathname === cards + "/c1") return json(card);
        });

        const preview = await screen.findByRole("link", { name: /Card ending in 4242/ });
        expect(Object.fromEntries(queries[0].searchParams)).toEqual({
            cardholderId: "holder",
            walletId: "wallet",
            page: "1",
            pageSize: "3",
            sortBy: "createdAt",
            sortDirection: "desc",
        });
        expect(screen.getByText("Sam at Acme")).toBeVisible();
        expect(screen.queryByRole("link", { name: "Sam at Acme" })).toBeNull();
        await user.click(preview);
        const back = await screen.findByRole("link", { name: "Back to cardholder" });
        expect(back).toHaveAttribute("href", path + "?walletId=wallet&status=inactive");
        await user.click(back);
        expect(await screen.findByRole("heading", { name: "Billing address" })).toBeVisible();
        await user.click(screen.getByRole("link", { name: "Show all cards" }));
        expect(await screen.findByRole("table", { name: "Cards" })).toBeVisible();
        expect(queries.at(-1)?.searchParams.get("walletId")).toBe("wallet");
        expect(queries.at(-1)?.searchParams.has("status")).toBe(false);
    });

    it("lists wallet cards and keeps the wallet tab and filters when returning from card details", async () => {
        const user = userEvent.setup();
        const walletPath = account + "/wallets";
        const holderPath = account + "/card-holders";
        const wallet = {
            ...card.treasuryAccount,
            currency: "USD",
            availableBalance: 0,
            createdAt: card.createdAt,
            updatedAt: card.createdAt,
        };
        const holder = {
            ...card.cardHolder,
            user: card.user,
            status: "active",
            billingCountry: "US",
            createdAt: card.createdAt,
        };
        const { fetch } = mount("/app" + walletPath, (_request, url) => {
            if (url.pathname === walletPath) return page([wallet]);
            if (url.pathname === walletPath + "/wallet") return json(wallet);
            if (url.pathname === account + "/transactions") return page([]);
            if (url.pathname === holderPath) return page([holder]);
            if (url.pathname === holderPath + "/holder") return json(holder);
            if (url.pathname === cards) return page([card]);
            if (url.pathname === cards + "/c1") return json(card);
        });
        const requestsTo = (path: string) =>
            fetch.mock.calls
                .map(([request]) => new URL((request as Request).url))
                .filter((url) => url.pathname.endsWith(path));

        const walletTable = within(await screen.findByRole("table", { name: "Wallets" }));
        expect(
            walletTable.queryByRole("columnheader", { name: "Cardholders" }),
        ).not.toBeInTheDocument();
        await user.click(await walletTable.findByRole("link", { name: "Operations" }));
        await screen.findByRole("heading", { name: "Operations" });
        const walletTabs = within(screen.getByRole("navigation", { name: "Wallet activity" }));
        expect(walletTabs.getByRole("link", { name: "Transactions" })).toHaveAttribute(
            "aria-current",
            "page",
        );
        expect(screen.queryByRole("table", { name: "Cardholders" })).not.toBeInTheDocument();
        expect(requestsTo(holderPath)).toHaveLength(0);
        await user.click(walletTabs.getByRole("link", { name: "Cards" }));
        const walletCards = within(await screen.findByRole("table", { name: "Cards" }));
        expect(walletCards.queryByRole("columnheader", { name: "Wallet" })).not.toBeInTheDocument();
        expect(screen.queryByRole("table", { name: "Transactions" })).not.toBeInTheDocument();
        await user.selectOptions(screen.getByRole("combobox", { name: "Status" }), "active");
        await waitFor(() =>
            expect(Object.fromEntries(requestsTo(cards).at(-1)!.searchParams)).toMatchObject({
                walletId: "wallet",
                status: "active",
            }),
        );
        await user.click(await walletCards.findByRole("link", { name: "Card ending in 4242" }));
        await screen.findByRole("heading", { name: "Card ending in 4242" });
        await user.click(screen.getByRole("link", { name: "Back to wallet" }));
        expect(await screen.findByRole("combobox", { name: "Status" })).toHaveValue("active");
        expect(
            within(screen.getByRole("navigation", { name: "Wallet activity" })).getByRole("link", {
                name: "Cards",
            }),
        ).toHaveAttribute("aria-current", "page");
        await user.click(await screen.findByRole("link", { name: "Acme Cardholder" }));
        await screen.findByRole("heading", { name: "Sam Smith" });

        const holderTabs = within(screen.getByRole("navigation", { name: "Cardholders" }));
        expect(holderTabs.getByRole("link", { name: "Details" })).toHaveAttribute(
            "aria-current",
            "page",
        );
        expect(screen.getByText("Billing address")).toBeInTheDocument();
        expect(screen.queryByRole("table", { name: "Cards" })).not.toBeInTheDocument();
        await user.click(holderTabs.getByRole("link", { name: "Cards" }));
        expect(holderTabs.getByRole("link", { name: "Cards" })).toHaveAttribute(
            "aria-current",
            "page",
        );
        expect(screen.queryByText("Billing address")).not.toBeInTheDocument();
        const cardTable = within(await screen.findByRole("table", { name: "Cards" }));
        await cardTable.findByRole("link", { name: "Card ending in 4242" });
        await user.selectOptions(screen.getByRole("combobox", { name: "Status" }), "active");
        await waitFor(() =>
            expect(requestsTo(cards).at(-1)?.searchParams.get("status")).toBe("active"),
        );
        const cardLink = await cardTable.findByRole("link", { name: "Card ending in 4242" });
        expect(requestsTo(cards).at(-1)?.searchParams.has("walletId")).toBe(false);
        expect(requestsTo(cards).at(-1)?.searchParams.get("cardholderId")).toBe("holder");
        expect(cardTable.getByRole("link", { name: "Operations" })).toHaveAttribute(
            "href",
            `/app${walletPath}/wallet`,
        );
        await user.click(cardLink);
        expect(await screen.findByRole("link", { name: "Acme Cardholder" })).toHaveAttribute(
            "href",
            `/app${account}/cardholders/holder`,
        );
        await user.click(screen.getByRole("link", { name: "Back to cardholder" }));
        expect(await screen.findByRole("combobox", { name: "Status" })).toHaveValue("active");
        expect(
            within(screen.getByRole("navigation", { name: "Cardholders" })).getByRole("link", {
                name: "Cards",
            }),
        ).toHaveAttribute("aria-current", "page");
        await user.click(screen.getByRole("link", { name: "Back to cardholders" }));
        await screen.findByRole("table", { name: "Cardholders" });
        expect(await screen.findByRole("link", { name: "Sam Smith" })).toBeInTheDocument();
    });

    it.each([
        ["Bookshop", "Bookshop"],
        [null, "Card transaction"],
    ] as const)(
        "links the transaction name once and restores both lists (merchant %s)",
        async (merchantName, title) => {
            const user = userEvent.setup();
            const transaction = {
                id: "tx-1",
                merchantName,
                type: "CARD_TRANSACTION",
                direction: "DEBIT",
                status: "COMPLETED",
                amount: 1250,
                currency: "usd",
                createdAt: card.createdAt,
            };
            mount(directory + "?status=active", (_request, url) => {
                if (url.pathname === cards) return page([card]);
                if (url.pathname === cards + "/c1") return json(card);
                if (url.pathname === "/cards/c1/transactions") return page([transaction]);
                if (url.pathname === account + "/transactions/tx-1")
                    return json({
                        ...transaction,
                        amount: "1250",
                        wallet: card.treasuryAccount,
                        card,
                    });
            });

            await user.click(await screen.findByRole("link", { name: "Card ending in 4242" }));
            const tabs = within(await screen.findByRole("navigation", { name: "Cards" }));
            await user.click(tabs.getByRole("link", { name: "Transactions" }));
            await user.selectOptions(
                await screen.findByRole("combobox", { name: "Status" }),
                "COMPLETED",
            );
            const table = within(await screen.findByRole("table", { name: "Transactions" }));
            const link = await table.findByRole("link", { name: title });
            expect(table.getAllByRole("link")).toHaveLength(1);
            expect(table.queryByText("Reference")).not.toBeInTheDocument();
            expect(link).toHaveAttribute("href", "/app" + account + "/transactions/tx-1");
            await user.click(link);
            expect(await screen.findByRole("heading", { name: title })).toBeVisible();
            expect(screen.getByText("tx-1")).toBeVisible();
            await user.click(screen.getByRole("link", { name: "Back to card" }));
            expect(await screen.findByRole("combobox", { name: "Status" })).toHaveValue(
                "COMPLETED",
            );
            await user.click(screen.getByRole("link", { name: "Back to cards" }));
            expect(await screen.findByRole("combobox", { name: "Status" })).toHaveValue("active");
        },
    );

    it.each([
        ["Bookshop", "Bookshop"],
        [null, "Card authorization"],
    ] as const)(
        "links the authorization name once and restores filters (merchant %s)",
        async (merchantName, title) => {
            const user = userEvent.setup();
            const authorization = {
                id: "auth-1",
                merchantName,
                amount: 1250,
                currency: "usd",
                status: "PENDING",
                approved: true,
                createdAt: card.createdAt,
                cardId: card,
                walletId: { ...card.treasuryAccount, account: { id: "acme" } },
            };
            mount(directory + "/c1/authorizations?approved=true", (_request, url) => {
                if (url.pathname === cards + "/c1") return json(card);
                if (url.pathname === cards + "/c1/authorizations") return page([authorization]);
                if (url.pathname === "/authorizations/auth-1") return json(authorization);
            });

            const table = within(await screen.findByRole("table", { name: "Authorizations" }));
            const link = await table.findByRole("link", { name: title });
            expect(table.getAllByRole("link")).toHaveLength(1);
            expect(table.queryByText("Reference")).not.toBeInTheDocument();
            expect(link).toHaveAttribute("href", directory + "/c1/authorizations/auth-1");
            await user.click(link);
            expect(
                await screen.findByRole("heading", { name: "Card authorization" }),
            ).toBeVisible();
            expect(screen.getByText("auth-1")).toBeVisible();
            expect(screen.getByText("Approved")).toBeVisible();
            await user.click(screen.getByRole("link", { name: "Back to card" }));
            expect(await screen.findByRole("combobox", { name: "Approval" })).toHaveValue("true");
        },
    );

    it.each([
        ["c2", "acme"],
        ["c1", "other"],
    ])(
        "rejects a direct authorization link for a different card or account (%s, %s)",
        async (cardId, accountId) => {
            mount(directory + "/c1/authorizations/auth-1", (_request, url) => {
                if (url.pathname === "/authorizations/auth-1")
                    return json({
                        id: "auth-1",
                        merchantName: "Bookshop",
                        cardId: { id: cardId },
                        walletId: { account: { id: accountId } },
                    });
            });
            expect(await screen.findByText("Authorization not found.")).toBeVisible();
            expect(screen.queryByText("Bookshop")).not.toBeInTheDocument();
        },
    );

    it("lists all account cards, loads individual card activity, and restores filters", async () => {
        const user = userEvent.setup();
        const queries: URL[] = [];
        const { fetch } = mount("/app" + account, (_request, url) => {
            if (url.pathname === cards) {
                queries.push(url);
                return page([card]);
            }
            if (url.pathname === cards + "/c1")
                return json({ ...card, user: { ...card.user, id: "other-member" } });
            if (url.pathname === "/cards/c1/transactions" || url.pathname === "/cards/c1/disputes")
                return page([]);
            if (url.pathname === cards + "/c1/authorizations") {
                if (url.searchParams.get("approved") === "false") return page([]);
                return page([
                    {
                        id: "auth-1",
                        amount: 1250,
                        currency: "usd",
                        status: "CLOSED",
                        approved: true,
                        merchantName: "Bookshop",
                        createdAt: card.createdAt,
                    },
                ]);
            }
        });

        await user.click(await screen.findByRole("link", { name: "Cards" }));
        await screen.findByRole("table", { name: "Cards" });
        await user.selectOptions(screen.getByRole("combobox", { name: "Status" }), "active");
        await user.click(await screen.findByRole("link", { name: "Card ending in 4242" }));
        const heading = await screen.findByRole("heading", { name: "Card ending in 4242" });
        expect(heading.closest("header")).toContainElement(
            screen.getByRole("button", { name: "Edit card" }),
        );
        expect(screen.queryByRole("button", { name: "View card details" })).not.toBeInTheDocument();
        for (const resource of ["Transactions", "Disputes"]) {
            const tabs = within(screen.getByRole("navigation", { name: "Cards" }));
            await user.click(tabs.getByRole("link", { name: resource }));
            const table = within(await screen.findByRole("table", { name: resource }));
            expect(table.queryByRole("columnheader", { name: "ID" })).not.toBeInTheDocument();
            expect(
                screen.getByRole("heading", { name: "Card ending in 4242" }).closest("header"),
            ).toContainElement(screen.getByRole("button", { name: "Edit card" }));
            expect(
                fetch.mock.calls.some(([request]) =>
                    new URL((request as Request).url).pathname.endsWith(
                        "/cards/c1/" + resource.toLowerCase(),
                    ),
                ),
            ).toBe(true);
        }
        const authorizationTab = within(
            screen.getByRole("navigation", { name: "Cards" }),
        ).getByRole("link", { name: "Authorizations" });
        expect(screen.getAllByRole("link", { name: "Authorizations" })).toEqual([authorizationTab]);
        await user.click(authorizationTab);
        expect(authorizationTab).toHaveAttribute("aria-current", "page");
        const authorizations = within(await screen.findByRole("table", { name: "Authorizations" }));
        expect(await authorizations.findByRole("cell", { name: "Bookshop" })).toBeVisible();
        await user.selectOptions(screen.getByRole("combobox", { name: "Approval" }), "false");
        expect(await authorizations.findByText("No results match these filters.")).toBeVisible();
        await user.click(screen.getByRole("link", { name: "Back to cards" }));
        expect(await screen.findByRole("combobox", { name: "Status" })).toHaveValue("active");
        expect(queries.at(-1)?.searchParams.get("status")).toBe("active");
    });

    it("opens card actions from the compact header and restores focus after the dialog", async ({
        onTestFinished,
    }) => {
        vi.stubGlobal("innerWidth", 859);
        onTestFinished(() => {
            vi.unstubAllGlobals();
        });
        mount(directory + "/c1", (_request, url) => {
            if (url.pathname === cards + "/c1") return json(card);
        });

        const user = userEvent.setup();
        const trigger = await screen.findByRole("button", { name: "Actions" });
        expect(screen.queryByRole("button", { name: "Edit card" })).toBeNull();
        trigger.focus();
        await user.keyboard("{Enter}");
        expect(screen.getByRole("menuitem", { name: "View card details" })).toBeVisible();
        expect(screen.getByRole("menuitem", { name: "Delete card" })).toBeVisible();
        await user.keyboard("{Escape}");
        expect(trigger).toHaveFocus();

        await user.click(trigger);
        await user.click(screen.getByRole("menuitem", { name: "Edit card" }));
        const editDialog = await screen.findByRole("dialog", { name: "Edit card" });
        expect(screen.queryByRole("menu")).toBeNull();
        await user.click(within(editDialog).getByRole("button", { name: "Cancel" }));
        expect(trigger).toHaveFocus();
    });

    it("creates a card from account resources and applies status and spending limits", async () => {
        const user = userEvent.setup();
        const create = vi.fn();
        const edit = vi.fn();
        let current = card;
        mount(directory, async (request, url) => {
            if (url.pathname === cards) return page([]);
            if (url.pathname === cards + "/c1") return json(current);
            if (url.pathname === account + "/card-holders") {
                expect(url.searchParams.get("status")).toBe("active");
                const search = url.searchParams.get("search");
                const holder = { ...card.cardHolder, user: card.user };
                if (search) return page(search === "sam@example.com" ? [holder] : []);
                return page([
                    holder,
                    { id: "other-holder", user: { ...card.user, email: "other@example.com" } },
                ]);
            }
            if (url.pathname === account + "/wallets") {
                const search = url.searchParams.get("search");
                if (search) return page(search === "Operations" ? [card.treasuryAccount] : []);
                return page([card.treasuryAccount, { id: "travel", name: "Travel" }]);
            }
            if (url.pathname === "/cards/create") {
                create(await request.json());
                return json(card);
            }
            if (url.pathname === "/cards/c1/edit") {
                current = { ...card, ...(await request.json()) };
                edit(request.method, current.status, current.spendingLimits);
                return json(current);
            }
            return json({}, 404);
        });

        await user.click(await screen.findByRole("button", { name: "Create card" }));
        const createDialog = within(screen.getByRole("dialog"));
        const createButton = createDialog.getByRole("button", { name: "Create card" });
        const cardholderGroup = within(createDialog.getByRole("group", { name: "Cardholder" }));
        const walletGroup = within(createDialog.getByRole("group", { name: "Wallet" }));
        const walletSearch = walletGroup.getByRole("searchbox");
        expect(createButton).toBeDisabled();
        expect(createDialog.queryByRole("group", { name: "Assigned to" })).toBeNull();

        await cardholderGroup.findByRole("radio", { name: "Sam Smith (other@example.com)" });
        await user.type(cardholderGroup.getByRole("searchbox"), "sam@example.com");
        await user.click(
            await cardholderGroup.findByRole("radio", { name: "Sam Smith (sam@example.com)" }),
        );
        expect(cardholderGroup.getAllByRole("radio")).toHaveLength(1);

        await walletGroup.findByRole("radio", { name: "Travel" });
        await user.type(walletSearch, "Operations");
        await user.click(await walletGroup.findByRole("radio", { name: "Operations" }));
        expect(walletGroup.getAllByRole("radio")).toHaveLength(1);
        await user.clear(walletSearch);
        await user.type(walletSearch, "missing{Enter}");
        await walletGroup.findByText("No matching options.");
        expect(walletGroup.getByRole("radio", { name: "Operations" })).toBeChecked();
        expect(create).not.toHaveBeenCalled();

        await user.click(createButton);
        await user.click(await screen.findByRole("button", { name: "Edit card" }));
        expect(create).toHaveBeenCalledWith({
            accountId: "acme",
            cardHolderId: "holder",
            walletId: "wallet",
        });

        const editDialog = screen.getByRole("dialog");
        await user.selectOptions(
            within(editDialog).getByRole("combobox", { name: "Status" }),
            "inactive",
        );
        await user.click(within(editDialog).getByRole("button", { name: "Add limit" }));
        await user.type(within(editDialog).getByRole("textbox", { name: "Amount (USD)" }), "12.34");
        await user.click(within(editDialog).getByRole("button", { name: "Save changes" }));
        await screen.findByText("$12.34");
        expect(edit).toHaveBeenCalledWith("PATCH", "inactive", [
            { amount: 1234, interval: "per_authorization" },
        ]);
    });

    it("resumes a pending replacement with its original reason and can delete the new card", async () => {
        const user = userEvent.setup();
        const replace = vi.fn();
        const remove = vi.fn();
        mount(directory + "/c1", async (request, url) => {
            if (url.pathname === cards + "/c1")
                return json({ ...card, status: "canceled", pendingReplacementReason: "stolen" });
            if (url.pathname === cards + "/c2") return json(replacement);
            if (url.pathname === cards) return page([]);
            if (url.pathname === "/cards/c1/replace") {
                replace(await request.json());
                return json(replacement);
            }
            if (url.pathname === "/cards/c2/delete") {
                remove(request.method);
                return new Response(null, { status: 204 });
            }
            return json({}, 404);
        });

        const resume = await screen.findByRole("button", { name: "Resume replacement" });
        expect(screen.queryByRole("button", { name: /Add limit|Edit limits/ })).toBeNull();
        await user.click(resume);
        const replaceDialog = screen.getByRole("alertdialog", { name: "Replace card" });
        expect(within(replaceDialog).getByRole("combobox", { name: "Reason" })).toBeDisabled();
        await user.click(within(replaceDialog).getByRole("button", { name: "Replace card" }));
        await screen.findByRole("heading", { name: "Card ending in 6789" });
        expect(replace).toHaveBeenCalledWith({ replacementReason: "stolen" });
        await user.click(screen.getByRole("button", { name: "Actions" }));
        await user.click(screen.getByRole("menuitem", { name: "Delete card" }));
        await user.click(
            within(screen.getByRole("alertdialog", { name: "Delete card" })).getByRole("button", {
                name: "Delete card",
            }),
        );
        await screen.findByRole("heading", { name: "Cards" });
        expect(remove).toHaveBeenCalledWith("POST");
    });

    it("starts with every card collapsed and only requests usage for the selected card", async () => {
        const user = userEvent.setup();
        const spendingLimits = [
            { interval: "per_authorization", amount: 7000 },
            { interval: "all_time", amount: 300000 },
            { interval: "yearly", amount: 200000 },
            { interval: "monthly", amount: 80000 },
            { interval: "weekly", amount: 50000 },
            { interval: "daily", amount: 25000 },
        ];
        const { fetch } = mount(
            "/app" + account,
            (_request, url) => {
                if (url.pathname === myCards)
                    return page([
                        card,
                        {
                            ...replacement,
                            treasuryAccount: { id: "travel", name: "Travel" },
                            spendingLimits,
                        },
                    ]);
                if (url.pathname === account + "/my-transactions") return page([]);
                if (url.pathname === myCards + "/c1/spending-limit-usage") return json([]);
                if (url.pathname === myCards + "/c2/spending-limit-usage")
                    return json(
                        spendingLimits.map((limit) => {
                            if (limit.interval === "per_authorization")
                                return {
                                    ...limit,
                                    postedAmount: null,
                                    pendingAmount: null,
                                    resetsAt: null,
                                };
                            return {
                                ...limit,
                                postedAmount: limit.interval === "monthly" ? 68000 : 3200,
                                pendingAmount: limit.interval === "monthly" ? 5600 : 0,
                                resetsAt:
                                    limit.interval === "all_time" ? null : "2027-01-01T00:00:00Z",
                            };
                        }),
                    );
            },
            false,
        );
        const list = within(await screen.findByRole("region", { name: "My cards" }));
        const first = await list.findByRole("button", { name: /Operations.*4242/ });
        const second = list.getByRole("button", { name: /Travel.*6789/ });
        expect(first).toHaveAttribute("aria-expanded", "false");
        expect(second).toHaveAttribute("aria-expanded", "false");
        expect(list.getByRole("link", { name: "Show all cards" })).toHaveAttribute(
            "href",
            "/app" + myCards,
        );
        expect(list.queryByText("Active")).toBeNull();
        expect(list.queryByRole("button", { name: /View card details/ })).toBeNull();
        const requests = () => fetch.mock.calls.map(([r]) => new URL((r as Request).url).pathname);
        expect(requests().some((path) => path.includes("spending-limit-usage"))).toBe(false);

        await user.click(second);
        expect(await list.findByText("Up to $64.00")).toBeVisible();
        expect(
            list.getAllByRole("progressbar").map((bar) => bar.getAttribute("aria-label")),
        ).toEqual(["Daily", "Weekly", "Monthly", "Yearly", "Lifetime"]);
        expect(list.getByRole("progressbar", { name: "Monthly" })).toHaveAttribute(
            "aria-valuenow",
            "92",
        );
        expect(list.getByText("$56.00 pending")).toBeVisible();
        expect(list.getByText("Per authorization")).toBeVisible();
        expect(list.getByText("$70.00")).toBeVisible();
        expect(list.getAllByText(/^Resets .*UTC$/)).toHaveLength(4);
        expect(requests().filter((path) => path.endsWith("spending-limit-usage"))).toEqual([
            expect.stringContaining(myCards + "/c2/"),
        ]);
        await user.click(first);
        expect(await list.findByText("No card-level spending limits are set.")).toBeVisible();
        expect(second).toHaveAttribute("aria-expanded", "false");
        expect(list.queryByRole("progressbar")).toBeNull();
        await user.keyboard("{Enter}");
        expect(first).toHaveAttribute("aria-expanded", "false");
        expect(list.queryByRole("region", { name: "Spending limits" })).toBeNull();
        await user.click(second);
        await user.click(list.getByRole("button", { name: /View card details.*6789/ }));
        expect(screen.getByRole("dialog", { name: "View card details" })).toBeVisible();
        expect(loadStripe).not.toHaveBeenCalled();
        expect(requests()).not.toContainEqual(
            expect.stringMatching(/\/(cards|overview|transactions|display-session)(\/|$)/),
        );
    });

    it("loads every page without auto-selecting a card and supports keyboard selection", async () => {
        const user = userEvent.setup();
        const rows = Array.from({ length: 101 }, (_, index) => ({
            ...card,
            id: String(index),
            last4: String(1000 + index),
        }));
        mount(
            "/app" + account,
            (_request, url) => {
                if (url.pathname === account + "/my-transactions") return page([]);
                if (url.pathname === myCards) {
                    const number = Number(url.searchParams.get("page"));
                    const size = Number(url.searchParams.get("pageSize"));
                    return json({
                        items: rows.slice((number - 1) * size, number * size),
                        page: number,
                        pageSize: size,
                        totalItems: rows.length,
                        totalPages: Math.ceil(rows.length / size),
                    });
                }
                if (url.pathname === myCards + "/100/spending-limit-usage")
                    return json([
                        {
                            interval: "per_authorization",
                            amount: 5000,
                            postedAmount: null,
                            pendingAmount: null,
                            resetsAt: null,
                        },
                    ]);
            },
            false,
        );
        const list = within(await screen.findByRole("region", { name: "My cards" }));
        const last = await list.findByRole("button", { name: /1100/ });
        expect(list.getAllByRole("button", { expanded: false })).toHaveLength(101);
        last.focus();
        await user.keyboard(" ");
        expect(await list.findByText("$50.00")).toBeVisible();
        expect(list.queryByRole("progressbar")).toBeNull();
        expect(last).toHaveFocus();
    });

    it("keeps all caps visible on usage failure and retries without estimating purchases on inactive cards", async () => {
        const user = userEvent.setup();
        const spendingLimits = [
            { interval: "daily", amount: 12000 },
            { interval: "per_authorization", amount: 2500 },
        ];
        let failed = true;
        mount(
            "/app" + account,
            (_request, url) => {
                if (url.pathname === account + "/my-transactions") return page([]);
                if (url.pathname === myCards)
                    return page([{ ...card, status: "inactive", spendingLimits }]);
                if (url.pathname === myCards + "/c1/spending-limit-usage")
                    return failed
                        ? json({}, 500)
                        : json([
                              {
                                  ...spendingLimits[0],
                                  postedAmount: 12400,
                                  pendingAmount: 100,
                                  resetsAt: "2027-01-01T00:00:00Z",
                              },
                              {
                                  ...spendingLimits[1],
                                  postedAmount: null,
                                  pendingAmount: null,
                                  resetsAt: null,
                              },
                          ]);
            },
            false,
        );
        const list = within(await screen.findByRole("region", { name: "My cards" }));
        const onlyCard = await list.findByRole("button", { name: /Operations/ });
        expect(onlyCard).toHaveAttribute("aria-expanded", "false");
        await user.click(onlyCard);
        expect(await list.findByText("Spending limit usage is unavailable.")).toBeVisible();
        expect(list.getByText("$120.00")).toBeVisible();
        expect(list.getByText("$25.00")).toBeVisible();
        expect(list.queryByText(/Up to/)).toBeNull();
        failed = false;
        await user.click(list.getByRole("button", { name: "Try again" }));
        expect(await list.findByText("$5.00 over the limit")).toBeVisible();
        expect(list.queryByText(/Up to/)).toBeNull();
    });

    it("shows members an empty My cards list when they have no assignments", async () => {
        mount(
            "/app" + myCards,
            (_request, url) => {
                if (url.pathname === myCards) return page([]);
            },
            false,
        );

        expect(
            await screen.findByText("You don’t have any cards assigned to you in this account."),
        ).toBeVisible();
    });

    it("lets a card manager open the card record from My cards and return to the same list", async () => {
        const user = userEvent.setup();
        const { router } = mount("/app" + myCards + "?search=4242", (_request, url) => {
            if (url.pathname === myCards) return page([card]);
            if (url.pathname === cards + "/c1") return json(card);
        });

        const list = within(await screen.findByRole("table", { name: "My cards" }));
        await user.click(await list.findByRole("link", { name: "Card ending in 4242" }));
        await screen.findByRole("heading", { name: "Card ending in 4242" });
        expect(screen.getByRole("button", { name: "Edit card" })).toBeVisible();
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

        await user.click(screen.getByRole("link", { name: "Back to My cards" }));
        await screen.findByRole("heading", { name: "My cards" });
        expect(router.state.location.search).toBe("?search=4242");
    });

    it.each(["assigned member", "card manager"])(
        "requires confirmation before revealing to the %s",
        async (viewer) => {
            const member = viewer === "assigned member";
            vi.stubEnv("VITE_STRIPE_PUBLISHABLE_KEY", "pk_test_example");
            const user = userEvent.setup();
            const calls: string[] = [];
            const destroy = vi.fn();
            const create = vi.fn((name: string) => {
                let ready: (() => void) | undefined;
                return {
                    destroy,
                    on: (_event: string, handler: () => void) => {
                        ready = handler;
                    },
                    mount: (parent: HTMLElement) => {
                        const iframe = document.createElement("iframe");
                        iframe.title = name;
                        parent.append(iframe);
                        ready?.();
                    },
                };
            });
            const retrieveIssuingCard = vi.fn(async () => {
                calls.push("retrieve");
                return {};
            });
            vi.mocked(loadStripe).mockResolvedValue({
                createEphemeralKeyNonce: vi.fn(async () => {
                    calls.push("nonce");
                    return { nonce: "nonce-example" };
                }),
                retrieveIssuingCard,
                elements: () => ({ create }),
            } as unknown as Awaited<ReturnType<typeof loadStripe>>);

            const { store, router } = mount(
                member ? "/app" + account : directory + "/c1",
                async (request, url) => {
                    if (url.pathname === myCards) return page([card]);
                    if (url.pathname === "/accounts/other/permissions") return json([]);
                    if (url.pathname === "/accounts/other/my-cards") return page([]);
                    if (url.pathname === cards + "/c1") return json(card);
                    if (url.pathname === "/cards/c1/display-session") {
                        expect(request.method).toBe("POST");
                        calls.push("session");
                        return json({ stripeCardId: "ic_example" });
                    }
                    if (url.pathname === "/cards/c1/ephemeral-key") {
                        expect(await request.json()).toEqual({ nonce: "nonce-example" });
                        calls.push("key");
                        return json({ ephemeralKeySecret: "ek_transient_example" });
                    }
                    return json({}, 404);
                },
                !member,
            );

            const personal = within(await screen.findByRole("list", { name: "Personal" }));
            const myCardsLink = personal.getByRole("link", { name: "My cards" });
            expect(myCardsLink).toBeVisible();
            if (member) {
                await user.click(myCardsLink);
                const table = within(await screen.findByRole("table", { name: "My cards" }));
                expect(await table.findByText("•••• 4242")).toBeVisible();
                expect(
                    screen.queryByRole("link", { name: "Card ending in 4242" }),
                ).not.toBeInTheDocument();
                expect(screen.queryByRole("link", { name: "Cards" })).not.toBeInTheDocument();
            }
            const open = await screen.findByRole("button", {
                name: member ? "View card details for card ending in 4242" : "View card details",
            });
            expect(calls).toEqual([]);
            await user.click(open);
            const confirmation = screen.getByRole("dialog", { name: "View card details" });
            expect(calls).toEqual([]);
            expect(loadStripe).not.toHaveBeenCalled();
            expect(screen.queryByTitle("issuingCardNumberDisplay")).not.toBeInTheDocument();
            await user.click(within(confirmation).getByRole("button", { name: "Cancel" }));
            expect(calls).toEqual([]);
            expect(open).toHaveFocus();

            await user.click(open);
            await user.click(screen.getByRole("button", { name: "Show details" }));
            await waitFor(() => expect(create).toHaveBeenCalledTimes(3));
            expect(calls).toEqual(["session", "nonce", "key", "retrieve"]);
            expect(loadStripe).toHaveBeenCalledWith("pk_test_example", {
                stripeAccount: "acct_acme",
                betas: ["issuing_elements_2"],
            });
            expect(retrieveIssuingCard).toHaveBeenCalledWith("ic_example", {
                nonce: "nonce-example",
                ephemeralKeySecret: "ek_transient_example",
            });
            expect(JSON.stringify(store.getState())).not.toContain("ek_transient_example");
            for (const name of [
                "issuingCardNumberDisplay",
                "issuingCardExpiryDisplay",
                "issuingCardCvcDisplay",
            ]) {
                expect(screen.getByTitle(name)).toBeInTheDocument();
            }

            await user.click(screen.getByRole("button", { name: "Hide details" }));
            expect(destroy).toHaveBeenCalledTimes(3);
            expect(screen.queryByTitle("issuingCardNumberDisplay")).not.toBeInTheDocument();
            await user.click(open);
            expect(screen.getByRole("button", { name: "Show details" })).toBeVisible();
            expect(calls).toEqual(["session", "nonce", "key", "retrieve"]);

            if (member) {
                await user.click(screen.getByRole("button", { name: "Show details" }));
                await waitFor(() => expect(create).toHaveBeenCalledTimes(6));
                await act(() => router.navigate("/app/accounts/other/my-cards"));
                expect(destroy).toHaveBeenCalledTimes(6);
                expect(screen.queryByTitle("issuingCardNumberDisplay")).not.toBeInTheDocument();
                expect(
                    await screen.findByText(
                        "You don’t have any cards assigned to you in this account.",
                    ),
                ).toBeVisible();
            }
        },
    );
});
