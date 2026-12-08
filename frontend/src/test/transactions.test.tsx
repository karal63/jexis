import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import App from "@/app/App";
import { createAppStore } from "@/app/store";
import { sessionReceived } from "@/features/auth/model/sessionSlice";
import type { AccountTransaction } from "@/features/transactions/transactionsApi";

const account = "/accounts/acme";
const transactions = `${account}/transactions`;
const directory = `/app${transactions}`;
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

function mount(path: string, allowed = true) {
    const listRequests: URL[] = [];
    const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
        const url = new URL((input as Request).url);
        url.pathname = url.pathname.replace(/^\/api(?=\/)/, "");
        if (url.pathname === `${account}/permissions`)
            return Response.json(allowed ? ["account.wallets.view", "account.cards.manage"] : []);
        if (url.pathname === `${account}/onboarding`) return Response.json({ status: "COMPLETED" });
        if (url.pathname === account)
            return Response.json({ id: "acme", firstName: "Acme", owner: { id: "owner" } });
        if (url.pathname === `${account}/wallets/${row.wallet.id}`)
            return Response.json(row.wallet);
        if (url.pathname === transactions) {
            listRequests.push(url);
            return Response.json({
                items: [row],
                page: 1,
                pageSize: 20,
                totalPages: 1,
                totalItems: 1,
            });
        }
        if (url.pathname === `${transactions}/${row.id}`) return Response.json(row);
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
    return { fetch, listRequests };
}

describe("account transactions", () => {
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
        expect(screen.queryByRole("link", { name: "•••• 4242" })).not.toBeInTheDocument();

        await user.click(screen.getByRole("link", { name: "Back to transactions" }));
        expect(await screen.findByRole("searchbox", { name: "Search" })).toHaveValue("supplies");
        expect(screen.getByRole("combobox", { name: "Status" })).toHaveValue("COMPLETED");
        await user.click(screen.getByRole("link", { name: "Show all transactions" }));
        await waitFor(() => expect(listRequests.at(-1)?.searchParams.has("walletId")).toBe(false));
    });

    it.each([directory, `${directory}/${row.id}`])(
        "protects %s without wallet access",
        async (path) => {
            const { fetch } = mount(path, false);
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
