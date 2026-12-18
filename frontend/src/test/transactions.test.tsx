import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import App from "@/app/App";
import { createAppStore } from "@/app/store";
import { sessionReceived } from "@/features/auth/model/sessionSlice";
import type { CardAuthorization } from "@/features/cards/cardsApi";
import type {
    AccountTransaction,
    TransactionDispute,
} from "@/features/transactions/transactionsApi";

const account = "/accounts/acme";
const transactions = `${account}/transactions`;
const accountAuthorizations = `${transactions}/authorizations`;
const directory = `/app${transactions}`;
const myTransactions = `${account}/my-transactions`;
const myAuthorizations = `${myTransactions}/authorizations`;
const row: AccountTransaction = {
    id: "transaction-1",
    amount: "-9007199254740993",
    currency: "usd",
    merchantAmount: "0",
    merchantCurrency: "jpy",
    merchantName: "Acme Supplies",
    merchantCategory: null,
    merchantCity: null,
    merchantCountry: "JP",
    bankName: null,
    bankAccountLast4: null,
    paymentMethod: "CARD",
    status: "COMPLETED",
    type: "CARD_TRANSACTION",
    direction: "DEBIT",
    createdAt: "2026-01-01T10:00:00",
    wallet: { id: "wallet-1", name: "Operations", deleted: false },
    card: { id: "card-1", last4: "4242", deleted: true },
};

function mount(
    path: string,
    permissions = ["account.wallets.view", "account.cards.manage", "account.cardholders.manage"],
    options: {
        pendingAuthorization?: boolean;
        authorization?: Partial<CardAuthorization>;
        dispute?: TransactionDispute;
        transaction?: Partial<AccountTransaction>;
    } = {},
) {
    const listRequests: URL[] = [];
    const personalRequests: URL[] = [];
    const authorizationRequests: URL[] = [];
    const accountAuthorizationRequests: URL[] = [];
    const cardRequests: URL[] = [];
    const submissions: unknown[] = [];
    const freezes: string[] = [];
    let dispute = options.dispute;
    let cardFrozen = false;
    const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
        const url = new URL((input as Request).url);
        url.pathname = url.pathname.replace(/^\/api(?=\/)/, "");
        if (url.pathname === `${account}/permissions`) return Response.json(permissions);
        if (url.pathname === `${account}/onboarding`) return Response.json({ status: "COMPLETED" });
        if (url.pathname === account)
            return Response.json({ id: "acme", firstName: "Acme", owner: { id: "owner" } });
        if (url.pathname === `${account}/wallets/${row.wallet.id}`)
            return Response.json({
                ...row.wallet,
                availableBalance: 0,
                currency: "USD",
                createdAt: row.createdAt,
                updatedAt: row.createdAt,
            });
        if (url.pathname === `${account}/cards`) {
            cardRequests.push(url);
            return Response.json({
                items: [],
                page: 1,
                pageSize: 20,
                totalPages: 0,
                totalItems: 0,
            });
        }
        if (url.pathname === transactions || url.pathname === myTransactions) {
            (url.pathname === myTransactions ? personalRequests : listRequests).push(url);
            return Response.json({
                items: [row],
                page: 1,
                pageSize: 20,
                totalPages: 1,
                totalItems: 1,
            });
        }
        if (
            url.pathname === "/authorizations/authorization-1" ||
            url.pathname === "/authorizations/other"
        ) {
            const other = url.pathname.endsWith("/other");
            return Response.json({
                id: other ? "other" : "authorization-1",
                merchantName: "Bookshop",
                cardId: { id: "card-2", last4: "6789", user: { id: other ? "member" : "admin" } },
                walletId: { id: "wallet-1", name: "Operations", account: { id: "acme" } },
                amount: 2500,
                currency: "usd",
                status: options.pendingAuthorization ? "PENDING" : "CLOSED",
                approved: !!options.pendingAuthorization,
                canFreezeCard: !!options.pendingAuthorization && !cardFrozen,
                cardDeleted: false,
                walletDeleted: false,
                transactionIds: [],
                createdAt: row.createdAt,
                ...options.authorization,
            });
        }
        if (url.pathname === myAuthorizations || url.pathname === accountAuthorizations) {
            const accountWide = url.pathname === accountAuthorizations;
            (accountWide ? accountAuthorizationRequests : authorizationRequests).push(url);
            return Response.json({
                items: [
                    {
                        id: "authorization-1",
                        merchantName: "Bookshop",
                        cardLast4: "6789",
                        amount: "2500",
                        currency: "usd",
                        status: options.pendingAuthorization ? "PENDING" : "CLOSED",
                        approved: !!options.pendingAuthorization,
                        canFreezeCard: !!options.pendingAuthorization && !cardFrozen,
                        createdAt: row.createdAt,
                        ...(accountWide && {
                            cardholderName: "Alex Taylor",
                            declineReason: "verification_failed",
                            merchantCity: "Warsaw",
                        }),
                    },
                ],
                page: 1,
                pageSize: 20,
                totalPages: 1,
                totalItems: 1,
            });
        }
        if (
            url.pathname === `${transactions}/${row.id}` ||
            url.pathname === `${myTransactions}/${row.id}`
        ) {
            return Response.json({ ...row, ...options.transaction, dispute });
        }
        if (url.pathname === `${transactions}/${row.id}/dispute/quote`) {
            return Response.json({ amount: "2500", currency: "usd" });
        }
        if (
            url.pathname === `${transactions}/${row.id}/dispute` &&
            (input as Request).method === "POST"
        ) {
            submissions.push(await (input as Request).json());
            dispute = {
                id: null,
                status: "SUBMISSION_PENDING",
                reason: "fraudulent",
                amount: "2500",
                currency: "usd",
                errorCode: null,
                fundsStatus: null,
                resolvedAt: null,
            };
            return Response.json(dispute, { status: 202 });
        }
        if (
            url.pathname === `${account}/authorizations/authorization-1/freeze-card` &&
            (input as Request).method === "POST"
        ) {
            freezes.push(url.pathname);
            cardFrozen = true;
            return Response.json({ id: "card-1", status: "inactive" });
        }
        return Response.json({}, { status: 404 });
    });
    const store = createAppStore();
    store.dispatch(
        sessionReceived({
            id: "admin",
            firstName: "Sam",
            lastName: "Smith",
            email: "sam@example.com",
            roles: ["USER"],
            isActivated: true,
            phoneNumber: null,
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
    return {
        fetch,
        listRequests,
        cardRequests,
        personalRequests,
        authorizationRequests,
        accountAuthorizationRequests,
        submissions,
        freezes,
    };
}

describe("my transactions", () => {
    it("lets a member view and filter their own card activity from Personal", async () => {
        const user = userEvent.setup();
        const { listRequests, personalRequests } = mount(`/app${account}`, []);
        const personal = within(await screen.findByRole("list", { name: "Personal" }));
        await user.click(personal.getByRole("link", { name: "My transactions" }));
        const table = within(await screen.findByRole("table", { name: "My transactions" }));
        expect(await table.findByText("•••• 4242")).toBeVisible();
        expect(table.getByText(row.merchantName!)).toBeVisible();
        expect(table.getByRole("link", { name: row.merchantName! })).toHaveAttribute(
            "href",
            `/app${myTransactions}/${row.id}`,
        );
        const typeFilter = within(screen.getByRole("combobox", { name: "Type" }));
        expect(typeFilter.queryByRole("option", { name: /transfer/i })).not.toBeInTheDocument();

        await user.selectOptions(screen.getByRole("combobox", { name: "Status" }), "COMPLETED");
        await waitFor(() => {
            expect(personalRequests.at(-1)?.searchParams.get("status")).toBe("COMPLETED");
        });
        expect(listRequests).toEqual([]);
    });

    it("lets account managers open an existing details page and return to their filtered list", async () => {
        const user = userEvent.setup();
        const { personalRequests } = mount(`/app${myTransactions}?status=COMPLETED`);
        const table = within(await screen.findByRole("table", { name: "My transactions" }));
        await user.click(await table.findByRole("link", { name: row.merchantName! }));
        await screen.findByRole("heading", { name: row.merchantName! });
        await user.click(screen.getByRole("link", { name: "Back to My transactions" }));
        expect(await screen.findByRole("combobox", { name: "Status" })).toHaveValue("COMPLETED");
        expect(personalRequests.at(-1)?.searchParams.get("status")).toBe("COMPLETED");
    });

    it("submits a fraud report from personal details and shows pending submission", async () => {
        const user = userEvent.setup();
        const { submissions } = mount(`/app${myTransactions}/${row.id}`, []);
        await user.click(
            await screen.findByRole("button", { name: "Report unauthorized purchase" }),
        );
        const dialog = within(screen.getByRole("dialog"));
        expect(await dialog.findByDisplayValue("25.00")).toBeVisible();
        const submit = dialog.getByRole("button", { name: "Submit dispute" });
        expect(submit).toBeDisabled();
        await user.click(dialog.getByRole("checkbox"));
        await user.click(submit);
        expect(await screen.findByText("Submission pending")).toBeVisible();
        expect(submissions).toEqual([
            expect.objectContaining({
                amount: "2500",
                confirmedUnauthorized: true,
                disputeEvidence: expect.objectContaining({ reason: "fraudulent" }),
            }),
        ]);
    });

    it("shows dispute milestones in order and dates only recorded events", async () => {
        mount(`/app${myTransactions}/${row.id}`, [], {
            dispute: {
                id: "dispute-1",
                status: "WON",
                reason: "fraudulent",
                amount: "1000",
                currency: "usd",
                errorCode: null,
                fundsStatus: "REINSTATED",
                reportedAt: "2026-01-02T10:00:00Z",
                fundsChangedAt: "2026-01-03T11:00:00Z",
                resolvedAt: "2026-01-04T12:00:00Z",
            },
        });

        const panel = within(await screen.findByRole("region", { name: "Card dispute" }));
        const timeline = within(panel.getByRole("list", { name: "Dispute timeline" }));
        const milestones = timeline.getAllByRole("listitem");
        expect(milestones.map((item) => item.querySelector("p")?.textContent)).toEqual([
            "Report received",
            "Submitted to Stripe",
            "Disputed funds reinstated",
            "Dispute won",
        ]);
        expect(milestones.map((item) => item.querySelector("time")?.dateTime)).toEqual([
            "2026-01-02T10:00:00Z",
            undefined,
            "2026-01-03T11:00:00Z",
            "2026-01-04T12:00:00Z",
        ]);
    });

    it("shows an expired legacy dispute without assuming it was submitted", async () => {
        mount(`/app${myTransactions}/${row.id}`, [], {
            dispute: {
                id: "dispute-2",
                status: "EXPIRED",
                reason: "fraudulent",
                amount: "1000",
                currency: "usd",
                errorCode: null,
                fundsStatus: null,
                openedAt: "2026-01-02T10:00:00",
                resolvedAt: "2026-01-04T12:00:00Z",
            },
        });

        const timeline = within(await screen.findByRole("list", { name: "Dispute timeline" }));
        expect(timeline.getByText("Dispute opened")).toBeVisible();
        expect(timeline.getByText("Dispute expired")).toBeVisible();
        expect(timeline.queryByText("Submitted to Stripe")).not.toBeInTheDocument();
    });

    it("freezes the member's card from a pending authorization after confirmation", async () => {
        const user = userEvent.setup();
        const { freezes } = mount(`/app${myAuthorizations}`, [], { pendingAuthorization: true });
        await user.click(await screen.findByRole("button", { name: "Freeze card" }));
        expect(freezes).toEqual([]);
        const dialog = within(screen.getByRole("dialog"));
        expect(dialog.getByText(/charge may still settle/)).toBeVisible();
        await user.click(dialog.getByRole("button", { name: "Freeze card" }));
        expect(await screen.findByText("Card frozen")).toBeVisible();
        await waitFor(() =>
            expect(screen.queryByRole("button", { name: "Freeze card" })).not.toBeInTheDocument(),
        );
        expect(freezes).toEqual([`${account}/authorizations/authorization-1/freeze-card`]);
    });

    it("opens the Authorizations tab as a member and filters by approval", async () => {
        const user = userEvent.setup();
        const { authorizationRequests, listRequests } = mount(`/app${myTransactions}`, []);
        const tabs = within(await screen.findByRole("navigation", { name: "My transactions" }));
        expect(tabs.getByRole("link", { name: "Transactions" })).toHaveAttribute(
            "aria-current",
            "page",
        );
        expect(authorizationRequests).toEqual([]);
        await user.click(tabs.getByRole("link", { name: "Authorizations" }));

        const table = within(await screen.findByRole("table", { name: "Authorizations" }));
        expect(await table.findByText("Bookshop")).toBeVisible();
        expect(table.getByText("•••• 6789")).toBeVisible();
        expect(table.getByText("Declined")).toBeVisible();
        expect(tabs.getByRole("link", { name: "Authorizations" })).toHaveAttribute(
            "aria-current",
            "page",
        );
        expect(screen.getByRole("link", { name: "My transactions" })).toHaveAttribute(
            "aria-current",
            "page",
        );
        await user.selectOptions(screen.getByRole("combobox", { name: "Approval" }), "false");
        await waitFor(() => {
            expect(authorizationRequests.at(-1)?.searchParams.get("approved")).toBe("false");
        });
        expect(listRequests).toEqual([]);

        await user.click(tabs.getByRole("link", { name: "Transactions" }));
        expect(await screen.findByRole("table", { name: "My transactions" })).toBeVisible();
        expect(screen.queryByRole("table", { name: "Authorizations" })).not.toBeInTheDocument();
    });
});

describe("authorization details", () => {
    const personalPath = `/app${myAuthorizations}/authorization-1`;
    const accountPath = `/app${accountAuthorizations}/authorization-1`;

    it("shows a signless request and refreshes the eligible card after freezing", async () => {
        const user = userEvent.setup();
        const { freezes } = mount(personalPath, [], {
            pendingAuthorization: true,
            authorization: { amount: "-2500" },
        });
        const receipt = within(await screen.findByRole("article"));
        expect(receipt.getByText("$25.00")).toBeVisible();
        expect(receipt.getByText("Amount requested")).toBeVisible();
        expect(receipt.getByText("Approved")).toBeVisible();
        expect(screen.getByText("Awaiting capture")).toBeVisible();
        expect(screen.getByText("•••• 6789").closest("a")).toBeNull();
        await user.click(receipt.getByRole("button", { name: "Copy authorization ID" }));
        expect(await navigator.clipboard.readText()).toBe("authorization-1");
        await user.click(screen.getByRole("button", { name: "Freeze card" }));
        expect(freezes).toEqual([]);
        const dialog = within(screen.getByRole("dialog"));
        expect(dialog.getByText(/ending in 6789/)).toBeVisible();
        await user.click(dialog.getByRole("button", { name: "Freeze card" }));
        expect(await screen.findByText("Card frozen")).toBeVisible();
        await waitFor(() =>
            expect(screen.queryByRole("button", { name: "Freeze card" })).toBeNull(),
        );
        expect(freezes).toEqual([`${account}/authorizations/authorization-1/freeze-card`]);
    });

    it("shows a decline reason separately from the closed state", async () => {
        mount(
            accountPath,
            ["account.authorizations.view", "account.wallets.view", "account.cards.manage"],
            {
                authorization: { declineReason: "verification_failed" },
            },
        );
        expect(await screen.findByText("Declined")).toBeVisible();
        expect(screen.getByText("Verification failed")).toBeVisible();
        expect(screen.getByText("Authorization closed")).toBeVisible();
        expect(screen.getByRole("link", { name: /6789/ })).toHaveAttribute(
            "href",
            "/app/accounts/acme/cards/card-2",
        );
        expect(screen.getByRole("link", { name: /Operations/ })).toHaveAttribute(
            "href",
            "/app/accounts/acme/wallets/wallet-1",
        );
        expect(screen.queryByText("Freeze card")).toBeNull();
        expect(screen.queryByText("View transaction")).toBeNull();
    });

    it("shows a reversal without assuming that it became a charge", async () => {
        mount(personalPath, [], { authorization: { approved: true, status: "REVERSED" } });
        expect(await screen.findByText("Reversed")).toBeVisible();
        expect(screen.getByText("Payment approved")).toBeVisible();
        expect(screen.getByText("Authorization reversed")).toBeVisible();
        expect(screen.queryByText("View transaction")).toBeNull();
        expect(screen.queryByText("Awaiting capture")).toBeNull();
    });

    it("does not infer an approval decision when it is missing", async () => {
        mount(personalPath, [], { authorization: { approved: null, status: "PENDING" } });
        expect(within(await screen.findByRole("article")).getByText("Pending")).toBeVisible();
        expect(screen.queryByText("Payment declined")).toBeNull();
        expect(screen.queryByText("Payment approved")).toBeNull();
        expect(screen.queryByText("Awaiting capture")).toBeNull();
    });

    it("links every capture and respects wallet and freeze permissions", async () => {
        mount(accountPath, ["account.authorizations.view", "account.wallets.view"], {
            authorization: {
                approved: true,
                status: "PENDING",
                transactionIds: ["first", "second"],
                canFreezeCard: false,
            },
        });
        expect(await screen.findByRole("link", { name: "View transaction 1" })).toHaveAttribute(
            "href",
            `${directory}/first`,
        );
        expect(screen.getByRole("link", { name: "View transaction 2" })).toHaveAttribute(
            "href",
            `${directory}/second`,
        );
        expect(screen.queryByText("Awaiting capture")).toBeNull();
        expect(screen.queryByText("Freeze card")).toBeNull();
    });

    it("hides account transaction links without wallet access", async () => {
        mount(accountPath, ["account.authorizations.view"], {
            authorization: { approved: true, transactionIds: [row.id] },
        });
        await screen.findByText("Authorization closed");
        expect(screen.queryByText("View transaction")).toBeNull();
    });

    it("returns from a personal capture through the authorization to the filtered list", async () => {
        const user = userEvent.setup();
        mount(`/app${myAuthorizations}?status=CLOSED`, [], {
            authorization: { approved: true, transactionIds: [row.id] },
        });
        const table = within(await screen.findByRole("table", { name: "Authorizations" }));
        await user.click(await table.findByRole("link", { name: "Bookshop" }));
        const link = await screen.findByRole("link", { name: "View transaction" });
        expect(link).toHaveAttribute("href", `/app${myTransactions}/${row.id}`);
        await user.click(link);
        await user.click(await screen.findByRole("link", { name: "Back to authorization" }));
        expect(await screen.findByRole("heading", { name: "Bookshop" })).toBeVisible();
        await user.click(screen.getByRole("link", { name: "Back to authorizations" }));
        expect(await screen.findByRole("combobox", { name: "Status" })).toHaveValue("CLOSED");
    });
});

describe("account transactions", () => {
    it("shows a purchase receipt, links accessible records and copies the full ID", async () => {
        const user = userEvent.setup();
        mount(`${directory}/${row.id}`, undefined, {
            transaction: {
                merchantCategory: "office_supplies",
                merchantCity: "Tokyo",
                card: { ...row.card!, deleted: false },
            },
        });
        const receipt = within(await screen.findByRole("article"));
        expect(receipt.getByRole("heading", { name: "Acme Supplies" })).toBeVisible();
        expect(receipt.getByText("office supplies")).toBeVisible();
        expect(receipt.getByText("Tokyo, JP")).toBeVisible();
        expect(receipt.getByText("-$90,071,992,547,409.93")).toBeVisible();
        expect(receipt.getByText("¥0")).toBeVisible();
        expect(screen.getByRole("link", { name: /Operations/ })).toHaveAttribute(
            "href",
            `/app${account}/wallets/wallet-1`,
        );
        expect(screen.getByRole("link", { name: /4242/ })).toHaveAttribute(
            "href",
            `/app${account}/cards/card-1`,
        );
        expect(screen.queryByRole("list", { name: "Dispute timeline" })).not.toBeInTheDocument();
        await user.click(receipt.getByRole("button", { name: "Copy transaction ID" }));
        expect(await navigator.clipboard.readText()).toBe(row.id);
        expect(await screen.findByText("Transaction ID copied")).toBeVisible();
    });

    it("shows the bank, transfer method and expected arrival without card actions", async () => {
        mount(`${directory}/${row.id}`, undefined, {
            transaction: {
                type: "INBOUND_TRANSFER",
                status: "PROCESSING",
                direction: "CREDIT",
                amount: "150000",
                merchantName: null,
                merchantCountry: null,
                merchantAmount: null,
                merchantCurrency: null,
                card: null,
                bankName: "Example Bank",
                bankAccountLast4: "8522",
                paymentMethod: "ACH",
                expectedArrivalDate: "2026-01-05",
            },
        });
        const receipt = within(await screen.findByRole("article"));
        expect(receipt.getByRole("heading", { name: "Example Bank" })).toBeVisible();
        expect(receipt.getByText("Processing")).toBeVisible();
        expect(receipt.getByText("$1,500.00")).toBeVisible();
        expect(receipt.getByText("Jan 5, 2026")).toHaveAttribute("datetime", "2026-01-05");
        expect(screen.getByText("•••• 8522")).toBeVisible();
        expect(screen.getByText("ACH")).toBeVisible();
        expect(screen.queryByText("Original merchant amount")).not.toBeInTheDocument();
        expect(screen.queryByText("Report unauthorized purchase")).not.toBeInTheDocument();
        expect(screen.queryByRole("link", { name: /Contact Jexis/ })).not.toBeInTheDocument();
    });

    it("keeps restricted relations as text and avoids repeating the same amount", async () => {
        mount(`/app${myTransactions}/${row.id}`, [], {
            transaction: {
                card: { ...row.card!, deleted: false },
                merchantAmount: row.amount,
                merchantCurrency: "USD",
            },
        });
        await screen.findByRole("article");
        expect(screen.getByText("Operations").closest("a")).toBeNull();
        expect(screen.getByText("•••• 4242").closest("a")).toBeNull();
        expect(screen.queryByText("Original merchant amount")).not.toBeInTheDocument();
        expect(screen.getByRole("link", { name: /Contact Jexis/ })).toHaveAttribute(
            "href",
            "mailto:hello@jexis.com",
        );
    });

    it("opens a transaction by name from the sidebar and returns to the list", async () => {
        const user = userEvent.setup();
        mount(`/app${account}`, ["account.wallets.view", "account.authorizations.view"]);
        await user.click(await screen.findByRole("link", { name: "Transactions" }));
        const table = within(await screen.findByRole("table", { name: "Transactions" }));
        const link = await table.findByRole("link", { name: row.merchantName! });
        expect(link).toHaveAttribute("href", `${directory}/${row.id}`);
        await user.click(link);
        expect(await screen.findByRole("heading", { name: row.merchantName! })).toBeVisible();
        await user.click(screen.getByRole("link", { name: "Back to transactions" }));
        expect(await screen.findByRole("table", { name: "Transactions" })).toBeVisible();
    });

    it.each([
        [
            "Transactions",
            accountAuthorizations,
            ["account.wallets.view", "account.authorizations.view"],
        ],
        ["My transactions", myAuthorizations, []],
    ] as const)(
        "opens authorization names from %s and restores the filtered tab",
        async (title, path, permissions) => {
            const user = userEvent.setup();
            mount(`/app${account}`, [...permissions]);
            await user.click(await screen.findByRole("link", { name: title }));
            const tabs = within(await screen.findByRole("navigation", { name: title }));
            await user.click(tabs.getByRole("link", { name: "Authorizations" }));
            await user.selectOptions(
                await screen.findByRole("combobox", { name: "Approval" }),
                "false",
            );
            const table = within(await screen.findByRole("table", { name: "Authorizations" }));
            const link = await table.findByRole("link", { name: "Bookshop" });
            expect(table.getAllByRole("link")).toHaveLength(1);
            expect(link).toHaveAttribute("href", `/app${path}/authorization-1`);
            await user.click(link);
            expect(
                await screen.findByRole("heading", { name: "Card authorization" }),
            ).toBeVisible();
            expect(screen.getByText("authorization-1")).toBeVisible();
            const back = screen.getByRole("link", { name: "Back to authorizations" });
            expect(back).toHaveAttribute("href", `/app${path}?approved=false`);
            await user.click(back);
            expect(await screen.findByRole("combobox", { name: "Approval" })).toHaveValue("false");
        },
    );

    it("opens the account Authorizations tab and filters declined attempts", async () => {
        const user = userEvent.setup();
        const { accountAuthorizationRequests, authorizationRequests } = mount(directory, [
            "account.wallets.view",
            "account.authorizations.view",
        ]);
        const tabs = within(await screen.findByRole("navigation", { name: "Transactions" }));
        expect(accountAuthorizationRequests).toEqual([]);
        await user.click(tabs.getByRole("link", { name: "Authorizations" }));

        const table = within(await screen.findByRole("table", { name: "Authorizations" }));
        expect(await table.findByText("Bookshop")).toBeVisible();
        expect(table.getByText("Alex Taylor")).toBeVisible();
        expect(table.getByText("•••• 6789")).toBeVisible();
        expect(
            table.queryByRole("columnheader", { name: "Decline reason" }),
        ).not.toBeInTheDocument();
        expect(table.queryByRole("columnheader", { name: "City" })).not.toBeInTheDocument();
        expect(table.queryByText("Verification failed")).not.toBeInTheDocument();
        expect(table.queryByText("Warsaw")).not.toBeInTheDocument();
        expect(tabs.getByRole("link", { name: "Authorizations" })).toHaveAttribute(
            "aria-current",
            "page",
        );
        await user.selectOptions(screen.getByRole("combobox", { name: "Approval" }), "false");
        await waitFor(() => {
            expect(accountAuthorizationRequests.at(-1)?.searchParams.get("approved")).toBe("false");
        });
        expect(authorizationRequests).toEqual([]);
    });

    it("hides account authorizations from transaction viewers without that permission", async () => {
        mount(directory, ["account.wallets.view"]);
        await screen.findByRole("table", { name: "Transactions" });
        expect(screen.queryByRole("link", { name: "Authorizations" })).not.toBeInTheDocument();
    });

    it("keeps other cardholders' authorizations out of My transactions for managers", async () => {
        mount(`/app${myAuthorizations}/other`, ["account.authorizations.view"]);
        expect(await screen.findByText("Authorization not found.")).toBeVisible();
        expect(screen.queryByText("Bookshop")).not.toBeInTheDocument();
    });

    it.each(["", "/authorization-1"])(
        "denies the direct account authorizations route %s to members",
        async (suffix) => {
            const { accountAuthorizationRequests, fetch } = mount(
                `/app${accountAuthorizations}${suffix}`,
                [],
            );
            await screen.findByRole("heading", { name: "Acme" });
            expect(screen.queryByRole("table", { name: "Authorizations" })).not.toBeInTheDocument();
            expect(accountAuthorizationRequests).toEqual([]);
            expect(
                fetch.mock.calls.some(([request]) =>
                    (request as Request).url.endsWith("/authorizations/authorization-1"),
                ),
            ).toBe(false);
        },
    );

    it("scopes both wallet tabs and restores the transaction tab and its filters", async () => {
        const user = userEvent.setup();
        const walletPath = `/app${account}/wallets/${row.wallet.id}`;
        const { fetch, listRequests, cardRequests } = mount(`${walletPath}?walletId=other-wallet`);

        const transactionSearch = within(
            await screen.findByRole("search", { name: "Transactions" }),
        );
        expect(transactionSearch.getByRole("combobox", { name: "Status" })).toHaveValue("");
        await user.selectOptions(
            transactionSearch.getByRole("combobox", { name: "Status" }),
            "COMPLETED",
        );
        await waitFor(() =>
            expect(Object.fromEntries(listRequests.at(-1)!.searchParams)).toMatchObject({
                walletId: row.wallet.id,
                status: "COMPLETED",
                page: "1",
            }),
        );
        expect(
            fetch.mock.calls.some(([request]) =>
                (request as Request).url.includes("/card-holders"),
            ),
        ).toBe(false);

        const tabs = within(screen.getByRole("navigation", { name: "Wallet activity" }));
        await user.click(tabs.getByRole("link", { name: "Cards" }));
        const cardStatus = within(await screen.findByRole("search", { name: "Cards" })).getByRole(
            "combobox",
            { name: "Status" },
        );
        expect(cardStatus).toHaveValue("");
        await user.selectOptions(cardStatus, "active");
        await waitFor(() =>
            expect(Object.fromEntries(cardRequests.at(-1)!.searchParams)).toMatchObject({
                walletId: row.wallet.id,
                status: "active",
            }),
        );
        await user.click(tabs.getByRole("link", { name: "Transactions" }));

        const table = within(screen.getByRole("table", { name: "Transactions" }));
        await user.click(await table.findByRole("link", { name: row.merchantName! }));
        await screen.findByRole("heading", { name: row.merchantName! });
        await user.click(screen.getByRole("link", { name: "Back to wallet" }));
        expect(
            within(await screen.findByRole("search", { name: "Transactions" })).getByRole(
                "combobox",
                { name: "Status" },
            ),
        ).toHaveValue("COMPLETED");
        expect(
            within(screen.getByRole("navigation", { name: "Wallet activity" })).getByRole("link", {
                name: "Transactions",
            }),
        ).toHaveAttribute("aria-current", "page");
    });

    it("shows wallet transactions for viewers without card access", async () => {
        const { cardRequests } = mount(`/app${account}/wallets/${row.wallet.id}?tab=cards`, [
            "account.wallets.view",
        ]);
        await screen.findByRole("table", { name: "Transactions" });
        expect(
            within(screen.getByRole("navigation", { name: "Wallet activity" })).queryByRole(
                "link",
                {
                    name: "Cards",
                },
            ),
        ).not.toBeInTheDocument();
        expect(cardRequests).toHaveLength(0);
    });

    it("keeps wallet scope and filters when returning from a transaction", async () => {
        const user = userEvent.setup();
        const { listRequests } = mount(`${directory}?walletId=${row.wallet.id}`);
        expect(await screen.findByRole("link", { name: "Transactions" })).toHaveAttribute(
            "aria-current",
            "page",
        );
        expect(await screen.findByRole("link", { name: "Operations" })).toHaveAttribute(
            "href",
            `/app${account}/wallets/${row.wallet.id}`,
        );

        await user.selectOptions(
            await screen.findByRole("combobox", { name: "Status" }),
            "COMPLETED",
        );
        await user.type(screen.getByRole("searchbox", { name: "Search" }), "supplies");
        await waitFor(() =>
            expect(Object.fromEntries(listRequests.at(-1)!.searchParams)).toMatchObject({
                walletId: row.wallet.id,
                sortBy: "createdAt",
                sortDirection: "desc",
                status: "COMPLETED",
                search: "supplies",
            }),
        );
        const table = within(screen.getByRole("table", { name: "Transactions" }));
        expect(await table.findByText("-$90,071,992,547,409.93")).toBeInTheDocument();
        await user.click(await table.findByRole("link", { name: row.merchantName! }));
        await screen.findByRole("heading", { name: row.merchantName! });
        expect(screen.getByText("¥0")).toBeInTheDocument();
        expect(screen.getByText("•••• 4242")).toBeInTheDocument();
        expect(screen.queryByRole("link", { name: /4242/ })).not.toBeInTheDocument();

        await user.click(screen.getByRole("link", { name: "Back to transactions" }));
        expect(await screen.findByRole("searchbox", { name: "Search" })).toHaveValue("supplies");
        expect(screen.getByRole("combobox", { name: "Status" })).toHaveValue("COMPLETED");
        await user.click(screen.getByRole("link", { name: "Show all transactions" }));
        await waitFor(() => expect(listRequests.at(-1)?.searchParams.has("walletId")).toBe(false));
    });

    it.each([directory, `${directory}/${row.id}`])(
        "protects %s without wallet access",
        async (path) => {
            const { fetch } = mount(path, []);
            await screen.findByRole("heading", { name: "Acme" });
            expect(screen.queryByRole("link", { name: "Transactions" })).not.toBeInTheDocument();
            expect(
                fetch.mock.calls.some(([request]) =>
                    (request as Request).url.includes(transactions),
                ),
            ).toBe(false);
        },
    );
});
