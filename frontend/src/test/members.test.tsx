import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import App from "@/app/App";
import { createAppStore } from "@/app/store";
import { sessionReceived } from "@/features/auth/model/sessionSlice";

const memberPath = "/accounts/acme/members/m-1";
const appPath = "/app/accounts/acme";
const teamGrant = ["account.members.manage"];
const member = {
    id: "m-1",
    user: {
        id: "person",
        firstName: "Jane",
        lastName: "Doe",
        email: "jane@example.com",
        publicId: "jane-doe-23",
    },
    account: { id: "acme", firstName: "Acme", owner: { id: "owner" } },
    role: "MEMBER",
    displayName: "Jane at Acme",
    effectiveDisplayName: "Jane at Acme",
};

function json(body: unknown, status = 200) {
    return new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
    });
}

function page(items: unknown[], page = 1, totalPages = 1) {
    return json({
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
    handle?: (request: Request, url: URL) => Response | Promise<Response | undefined> | undefined,
) {
    const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
        const request = input as Request;
        const url = new URL(request.url);
        url.pathname = url.pathname.replace(/^\/api(?=\/)/, "");
        if (url.pathname.endsWith("/permissions")) return json(permissions);
        if (url.pathname.endsWith("/onboarding")) return json({ status: "COMPLETED" });
        if (url.pathname === "/accounts/acme")
            return json({ id: "acme", firstName: "Acme", owner: { id: "owner" } });
        return (await handle?.(request, url)) ?? json({}, 404);
    });
    const store = createAppStore();
    store.dispatch(
        sessionReceived({
            id: "owner",
            firstName: "Sam",
            lastName: "Smith",
            email: "sam@example.com",
            publicId: "sam-smith-42",
            phoneNumber: null,
            roles: ["USER"],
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

describe("account Team", () => {
    it.each(["/members", "/members/m-1/transactions"])(
        "guards direct visits to %s",
        async (route) => {
            const fetch = mount(appPath + route, []);
            await screen.findByRole("heading", { name: "Acme" });
            expect(screen.queryByRole("link", { name: "Team" })).toBeNull();
            expect(
                fetch.mock.calls.some(([input]) =>
                    new URL((input as Request).url).pathname.includes("/members"),
                ),
            ).toBe(false);
        },
    );

    it.each([
        [true, "Enabled"],
        [false, "Disabled"],
    ] as const)(
        "shows 2FA status (%s) in the directory and overview",
        async (twoFactorEnabled, label) => {
            const user = userEvent.setup();
            const target = { ...member, twoFactorEnabled };
            mount(appPath + "/members", teamGrant, (_request, url) => {
                if (url.pathname === "/accounts/acme/members") return page([target]);
                if (url.pathname === memberPath) return json(target);
                if (url.pathname === memberPath + "/cards") return page([]);
            });
            expect(await screen.findByRole("cell", { name: label })).toBeVisible();
            expect(screen.getByRole("columnheader", { name: "2FA" })).toBeVisible();
            await user.click(screen.getByRole("link", { name: "Jane at Acme" }));
            expect(await screen.findByText("Two-factor authentication")).toBeVisible();
            expect(screen.getByText(label)).toBeVisible();
        },
    );

    it("paginates filtered directory results and loads the selected record tab", async () => {
        const user = userEvent.setup();
        const queries: URL[] = [];
        const fetch = mount(appPath, teamGrant, (_request, url) => {
            if (url.pathname === "/accounts/acme/members") {
                queries.push(url);
                return page([member], Number(url.searchParams.get("page")), 2);
            }
            if (url.pathname === memberPath) return json(member);
            if (url.pathname === memberPath + "/cards")
                return page([
                    {
                        id: "c1",
                        last4: "4242",
                        brand: "visa",
                        type: "virtual",
                        status: "active",
                        createdAt: "2026-01-01T00:00:00",
                    },
                ]);
            if (url.pathname.startsWith(memberPath + "/")) return page([]);
        });
        await user.click(await screen.findByRole("link", { name: "Team" }));
        await screen.findByRole("link", { name: "Jane at Acme" });
        expect(screen.queryByText("Disabled")).toBeNull();
        await user.selectOptions(screen.getByRole("combobox", { name: "Role" }), "MEMBER");
        await waitFor(() => expect(queries.at(-1)?.searchParams.get("role")).toBe("MEMBER"));
        const search = screen.getByRole("searchbox");
        await user.type(search, "Jane");
        await waitFor(() => expect(queries.at(-1)?.searchParams.get("search")).toBe("Jane"));
        expect(queries.map((url) => url.searchParams.get("search")).filter(Boolean)).toEqual([
            "Jane",
        ]);
        expect(search).toHaveFocus();
        expect(queries.at(-1)?.searchParams.get("role")).toBe("MEMBER");
        await user.click(screen.getByRole("button", { name: "Email address" }));
        await waitFor(() => expect(queries.at(-1)?.searchParams.get("sortBy")).toBe("email"));
        await user.click(await screen.findByRole("button", { name: "Next" }));
        await waitFor(() => expect(queries.at(-1)?.searchParams.get("page")).toBe("2"));
        await user.click(await screen.findByRole("link", { name: "Jane at Acme" }));
        await screen.findByText("•••• 4242");
        expect(screen.queryByText("Two-factor authentication")).toBeNull();
        expect(screen.queryByRole("button", { name: "Change role" })).toBeNull();
        expect(
            fetch.mock.calls.some(([input]) => (input as Request).url.includes("/transactions")),
        ).toBe(false);
        for (const resource of ["Transactions", "Authorizations", "Disputes"]) {
            const tabs = within(screen.getByRole("navigation", { name: "Member records" }));
            await user.click(tabs.getByRole("link", { name: resource }));
            await screen.findByRole("table", { name: resource });
            await waitFor(() =>
                expect(
                    fetch.mock.calls.some(([input]) =>
                        new URL((input as Request).url).pathname.endsWith(
                            memberPath + "/" + resource.toLowerCase(),
                        ),
                    ),
                ).toBe(true),
            );
            expect(screen.queryByText("•••• 4242")).toBeNull();
        }
        await user.click(screen.getByRole("link", { name: "Back to members" }));
        await screen.findByRole("link", { name: "Jane at Acme" });
        expect(screen.getByRole("searchbox")).toHaveValue("Jane");
    });

    const recordGrants = [
        ...teamGrant,
        "account.cards.manage",
        "account.wallets.view",
        "account.cardholders.manage",
        "account.authorizations.view",
    ];
    const createdAt = "2026-01-01T10:00:00";
    const wallet = {
        id: "w1",
        name: "Operations",
        currency: "usd",
        createdAt,
        updatedAt: createdAt,
    };
    const holder = {
        id: "h1",
        name: "Jane Doe",
        user: member.user,
        status: "active",
        billingCountry: "US",
        createdAt,
    };
    const card = {
        id: "c1",
        last4: "4242",
        brand: "visa",
        type: "virtual",
        status: "active",
        user: member.user,
        cardHolder: holder,
        treasuryAccount: wallet,
        createdAt,
        currency: "usd",
    };
    const payment = { amount: 1250, currency: "usd", createdAt, merchantName: "Bookshop" };
    const transaction = {
        ...payment,
        id: "tx1",
        status: "COMPLETED",
        type: "CARD_TRANSACTION",
        direction: "DEBIT",
    };
    const authorization = { ...payment, id: "au1", status: "CLOSED", approved: true };
    const dispute = {
        ...payment,
        id: "d1",
        reason: "fraudulent",
        status: "WON",
        wallet,
        transaction,
    };

    function recordResponse(_request: Request, url: URL) {
        switch (url.pathname) {
            case "/accounts/acme/members":
                return page([member]);
            case memberPath:
                return json(member);
            case memberPath + "/cards":
                return page([card]);
            case memberPath + "/transactions":
                return page([transaction]);
            case memberPath + "/authorizations":
                return page([authorization]);
            case memberPath + "/disputes":
                return page([dispute]);
            case "/accounts/acme/cards/c1":
                return json(card);
            case "/accounts/acme/card-holders/h1":
                return json(holder);
            case "/accounts/acme/wallets/w1":
                return json(wallet);
            case "/accounts/acme/transactions":
                return page([]);
            case "/accounts/acme/transactions/tx1":
                return json({ ...transaction, wallet, card, dispute });
            case "/authorizations/au1":
                return json({
                    ...authorization,
                    cardId: card,
                    walletId: { ...wallet, account: member.account },
                });
        }
    }

    it("shows a member profile and returns from an assigned card to the overview", async () => {
        const user = userEvent.setup();
        const queries: URLSearchParams[] = [];
        mount(appPath + "/members?role=MEMBER", recordGrants, (request, url) => {
            if (url.pathname === memberPath + "/cards") queries.push(url.searchParams);
            return recordResponse(request, url);
        });
        await user.click(await screen.findByRole("link", { name: member.effectiveDisplayName }));
        const tabs = within(await screen.findByRole("navigation", { name: "Member records" }));
        expect(tabs.getByRole("link", { name: "Overview" })).toHaveAttribute(
            "aria-current",
            "page",
        );
        expect(screen.getByText("JD")).toBeVisible();
        expect(screen.getByText("Jane Doe")).toBeVisible();
        expect(screen.getByRole("link", { name: member.user.email })).toHaveAttribute(
            "href",
            "mailto:jane@example.com",
        );
        await user.click(screen.getByRole("button", { name: "Copy email address" }));
        expect(await navigator.clipboard.readText()).toBe(member.user.email);
        await user.click(screen.getByRole("button", { name: "Copy public ID" }));
        expect(await navigator.clipboard.readText()).toBe(member.user.publicId);
        const preview = await screen.findByRole("link", { name: /Card ending in 4242/ });
        expect(queries[0].get("pageSize")).toBe("3");
        expect(queries[0].get("sortBy")).toBe("createdAt");
        expect(queries[0].get("sortDirection")).toBe("desc");
        await user.click(preview);
        await user.click(await screen.findByRole("link", { name: "Back to member" }));
        await screen.findByRole("heading", { name: "Assigned cards" });
        await user.click(screen.getByRole("link", { name: "Show all cards" }));
        await screen.findByRole("table", { name: "Cards" });
        expect(screen.getByRole("link", { name: "Back to members" })).toHaveAttribute(
            "href",
            appPath + "/members?role=MEMBER",
        );
        await waitFor(() => expect(queries.at(-1)?.get("pageSize")).toBe("20"));
    });

    it("keeps card previews read-only with Team access and protects owner actions", async () => {
        mount("/app" + memberPath, [...teamGrant, "account.members.roles.edit"], (request, url) =>
            url.pathname === memberPath
                ? json({
                      ...member,
                      role: "OWNER",
                      user: { ...member.user, id: "owner", publicId: null },
                  })
                : recordResponse(request, url),
        );
        await screen.findByText("•••• 4242");
        expect(screen.queryByRole("link", { name: /Card ending in/ })).toBeNull();
        expect(screen.queryByRole("button", { name: "Change role" })).toBeNull();
        expect(screen.queryByRole("button", { name: "Actions" })).toBeNull();
        expect(screen.queryByRole("button", { name: "Copy public ID" })).toBeNull();
        expect(screen.getByRole("button", { name: "Edit display name" })).toBeVisible();
    });

    it.each([
        ["Cards", "Card ending in 4242", "/cards/c1", "Card ending in 4242"],
        ["Cards", "Jane Doe", "/cardholders/h1", "Jane Doe"],
        ["Cards", "Operations", "/wallets/w1", "Operations"],
        ["Transactions", "Bookshop", "/transactions/tx1", "Bookshop"],
        ["Authorizations", "Bookshop", "/transactions/authorizations/au1", "Card authorization"],
        ["Disputes", "Fraudulent", "/transactions/tx1", "Bookshop"],
        ["Disputes", "Operations", "/wallets/w1", "Operations"],
    ])(
        "opens %s → %s and restores the member tab and Team filters",
        async (tab, name, path, title) => {
            const user = userEvent.setup();
            mount(appPath + "/members?role=MEMBER", recordGrants, recordResponse);
            await user.click(
                await screen.findByRole("link", { name: member.effectiveDisplayName }),
            );
            const tabs = within(await screen.findByRole("navigation", { name: "Member records" }));
            await user.click(tabs.getByRole("link", { name: tab }));
            await user.selectOptions(
                await screen.findByRole("combobox", { name: "Rows per page" }),
                "50",
            );
            const table = within(await screen.findByRole("table", { name: tab }));
            const link = await table.findByRole("link", { name });
            expect(link).toHaveAttribute("href", appPath + path);
            await user.click(link);
            expect(await screen.findByRole("heading", { name: title })).toBeVisible();
            if (name === "Fraudulent")
                expect(screen.getByRole("list", { name: "Dispute timeline" })).toBeVisible();
            await user.click(screen.getByRole("link", { name: "Back to member" }));
            expect(await screen.findByRole("table", { name: tab })).toBeVisible();
            expect(await screen.findByRole("combobox", { name: "Rows per page" })).toHaveValue(
                "50",
            );
            expect(screen.getByRole("link", { name: "Back to members" })).toHaveAttribute(
                "href",
                appPath + "/members?role=MEMBER",
            );
        },
    );

    it.each(["cards", "transactions", "authorizations", "disputes"])(
        "shows member %s without links when only Team access is granted",
        async (tab) => {
            mount("/app" + memberPath + "/" + tab, teamGrant, recordResponse);
            const table = within(await screen.findByRole("table"));
            await table.findByRole("cell", {
                name:
                    tab === "cards"
                        ? /•••• 4242$/
                        : tab === "disputes"
                          ? /Fraudulent$/
                          : /Bookshop$/,
            });
            expect(table.queryByRole("link")).not.toBeInTheDocument();
        },
    );

    it("keeps deleted cardholders and wallets as text", async () => {
        mount("/app" + memberPath + "/cards", recordGrants, (request, url) =>
            url.pathname === memberPath + "/cards"
                ? page([{ ...card, cardholderDeleted: true, walletDeleted: true }])
                : recordResponse(request, url),
        );
        const table = within(await screen.findByRole("table"));
        expect(await table.findByText("Jane Doe")).toBeVisible();
        expect(table.getByText("Operations")).toBeVisible();
        expect(table.getAllByRole("link")).toEqual([
            table.getByRole("link", { name: "Card ending in 4242" }),
        ]);
    });

    it("resets pagination when a text filter changes and clears it without submitting", async () => {
        const user = userEvent.setup();
        const queries: URLSearchParams[] = [];
        mount(appPath + "/members/m-1?page=2", teamGrant, (_request, url) => {
            if (url.pathname === memberPath) return json(member);
            if (url.pathname === memberPath + "/cards") {
                queries.push(url.searchParams);
                return page([], Number(url.searchParams.get("page")), 2);
            }
        });
        const brand = await screen.findByRole("textbox", { name: "Card brand" });
        await waitFor(() => expect(queries.at(-1)?.get("page")).toBe("2"));
        await user.type(brand, "visa");
        await waitFor(() => expect(queries.at(-1)?.get("brand")).toBe("visa"));
        expect(queries.at(-1)?.get("page")).toBe("1");
        expect(brand).toHaveFocus();

        await user.type(brand, "card");
        await user.click(screen.getByRole("button", { name: "Clear filters" }));
        await waitFor(() => expect(queries.at(-1)?.get("brand")).toBeNull());
        expect(brand).toHaveValue("");
    });

    it("adds members by public ID and saves an account display name", async () => {
        const user = userEvent.setup();
        let addBody: unknown;
        let nameBody: unknown;
        let currentMember = member;
        mount(
            appPath + "/members",
            [...teamGrant, "account.members.roles.edit"],
            async (request, url) => {
                if (url.pathname === "/members/add") {
                    addBody = await request.json();
                    return json(currentMember);
                }
                if (url.pathname === memberPath + "/display-name") {
                    nameBody = await request.json();
                    currentMember = {
                        ...member,
                        displayName: "J. Doe",
                        effectiveDisplayName: "J. Doe",
                    };
                    return json(currentMember);
                }
                if (url.pathname === "/accounts/acme/members")
                    return page(addBody ? [currentMember] : []);
                if (url.pathname === memberPath) return json(currentMember);
                if (url.pathname === memberPath + "/cards") return page([]);
            },
        );
        await user.click(await screen.findByRole("button", { name: "Add member" }));
        const addDialog = screen.getByRole("dialog");
        await user.type(
            within(addDialog).getByRole("textbox", { name: "Public ID" }),
            "jane-doe-23",
        );
        await user.click(within(addDialog).getByRole("button", { name: "Add member" }));
        await user.click(await screen.findByRole("link", { name: "Jane at Acme" }));
        expect(addBody).toEqual({ accountId: "acme", publicId: "jane-doe-23", role: "MEMBER" });
        await user.click(await screen.findByRole("button", { name: "Edit display name" }));
        const nameDialog = screen.getByRole("dialog");
        const input = within(nameDialog).getByRole("textbox", { name: "Display name" });
        await user.clear(input);
        await user.type(input, "J. Doe");
        await user.click(within(nameDialog).getByRole("button", { name: "Save name" }));
        await screen.findByRole("heading", { name: "J. Doe" });
        expect(nameBody).toEqual({ displayName: "J. Doe" });
        expect(screen.getByRole("button", { name: "Change role" })).toBeVisible();
        const notices = within(await screen.findByRole("region", { name: "Notifications (F8)" }));
        expect(notices.getByText("Jane at Acme was added to this account.")).toBeVisible();
        expect(notices.getByText("Display name updated.")).toBeVisible();
    });

    it("changes a role from the row menu and confirms it when the row leaves the filter", async () => {
        const user = userEvent.setup();
        let currentMember = member;
        mount(
            appPath + "/members?role=MEMBER",
            [...teamGrant, "account.members.roles.edit"],
            async (request, url) => {
                if (url.pathname === memberPath + "/edit" && request.method === "PATCH") {
                    const { role } = await request.json();
                    currentMember = { ...member, role };
                    return json(currentMember);
                }
                if (url.pathname === "/accounts/acme/members") {
                    return page(
                        url.searchParams.get("role") === currentMember.role ? [currentMember] : [],
                    );
                }
            },
        );
        const actions = await screen.findByRole("button", { name: "Actions for Jane at Acme" });
        actions.focus();
        await user.keyboard("{Enter}");
        await user.click(await screen.findByRole("menuitem", { name: "Change role" }));
        const dialog = screen.getByRole("dialog", { name: "Change role" });
        await user.selectOptions(within(dialog).getByRole("combobox", { name: "Role" }), "ADMIN");
        await user.click(within(dialog).getByRole("button", { name: "Save role" }));

        const notices = within(await screen.findByRole("region", { name: "Notifications (F8)" }));
        expect(await notices.findByText("Role updated for Jane at Acme.")).toBeVisible();
        await screen.findByText("No results match these filters.");
        expect(screen.queryByRole("link", { name: "Jane at Acme" })).toBeNull();
        notices.getByRole("button", { name: "Dismiss notification" }).focus();
        await user.keyboard("{Enter}");
        expect(screen.queryByRole("region", { name: "Notifications (F8)" })).toBeNull();
    });

    it("lets an admin remove a member from the directory and protects the account owner", async () => {
        const user = userEvent.setup();
        const owner = {
            ...member,
            id: "m-owner",
            user: { ...member.user, id: "owner", email: "owner@example.com" },
            role: "OWNER",
            effectiveDisplayName: "Account Owner",
        };
        let removed = false;
        mount(appPath + "/members", teamGrant, (request, url) => {
            if (url.pathname === memberPath + "/remove" && request.method === "POST") {
                removed = true;
                return new Response(null, { status: 204 });
            }
            if (url.pathname === "/accounts/acme/members")
                return page(removed ? [owner] : [owner, member]);
        });

        const ownerActions = await screen.findByRole("button", {
            name: "Actions for Account Owner",
        });
        await user.click(ownerActions);
        expect(screen.getByRole("menuitem", { name: "Edit display name" })).toBeVisible();
        expect(screen.queryByRole("menuitem", { name: "Remove member" })).toBeNull();
        await user.keyboard("{Escape}");
        expect(ownerActions).toHaveFocus();

        await user.click(screen.getByRole("button", { name: "Actions for Jane at Acme" }));
        expect(screen.queryByRole("menuitem", { name: "Change role" })).toBeNull();
        await user.click(screen.getByRole("menuitem", { name: "Remove member" }));
        const dialog = screen.getByRole("alertdialog", { name: "Remove member" });
        await user.click(within(dialog).getByRole("button", { name: "Remove member" }));

        const notices = within(await screen.findByRole("region", { name: "Notifications (F8)" }));
        expect(
            await notices.findByText("Jane at Acme was removed from this account."),
        ).toBeVisible();
        await waitFor(() =>
            expect(screen.queryByRole("link", { name: "Jane at Acme" })).toBeNull(),
        );
        expect(screen.getByRole("link", { name: "Account Owner" })).toBeVisible();
    });

    it("keeps the removal notification visible when returning from member details", async () => {
        const user = userEvent.setup();
        mount(appPath + "/members/m-1", teamGrant, (request, url) => {
            if (url.pathname === memberPath) return json(member);
            if (url.pathname === memberPath + "/cards") return page([]);
            if (url.pathname === memberPath + "/remove" && request.method === "POST") {
                return new Response(null, { status: 204 });
            }
            if (url.pathname === "/accounts/acme/members") return page([]);
        });
        await user.click(await screen.findByRole("button", { name: "Actions" }));
        await user.click(await screen.findByRole("menuitem", { name: "Remove member" }));
        const dialog = screen.getByRole("alertdialog", { name: "Remove member" });
        await user.click(within(dialog).getByRole("button", { name: "Remove member" }));
        await screen.findByRole("heading", { name: "Members" });

        const notices = within(await screen.findByRole("region", { name: "Notifications (F8)" }));
        expect(
            await notices.findByText("Jane at Acme was removed from this account."),
        ).toBeVisible();
    });

    it("keeps the member visible if removing them fails", async () => {
        const user = userEvent.setup();
        mount(appPath + "/members/m-1", teamGrant, (_request, url) => {
            if (url.pathname === memberPath) return json(member);
            if (url.pathname === memberPath + "/cards") return page([]);
            if (url.pathname === memberPath + "/remove")
                return json({ code: "CARD_REPLACEMENT_PENDING" }, 409);
        });
        await user.click(await screen.findByRole("button", { name: "Actions" }));
        await user.click(await screen.findByRole("menuitem", { name: "Remove member" }));
        const dialog = screen.getByRole("alertdialog");
        expect(dialog).toHaveTextContent("Their cards in this account will be canceled.");
        await user.click(within(dialog).getByRole("button", { name: "Remove member" }));
        expect(await within(dialog).findByRole("alert")).toHaveTextContent(
            "Complete the pending replacement first.",
        );
        expect(screen.queryByText("Jane at Acme was removed from this account.")).toBeNull();
        await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
        expect(screen.getByRole("heading", { name: "Jane at Acme" })).toBeVisible();
    });

    it("shows a copyable public ID in the user profile", async () => {
        const user = userEvent.setup();
        mount("/app/settings", []);
        expect(await screen.findByText("sam-smith-42")).toBeVisible();
        await user.click(screen.getByRole("button", { name: "Copy public ID" }));
        expect(await navigator.clipboard.readText()).toBe("sam-smith-42");
        expect(screen.getByRole("status")).toHaveTextContent("Public ID copied.");
    });
});
