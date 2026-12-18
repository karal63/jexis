import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import App from "@/app/App";
import { createAppStore } from "@/app/store";
import { sessionReceived } from "@/features/auth/model/sessionSlice";
import type { Cardholder } from "@/features/cardholders/cardholdersApi";
import { sessionEnded } from "@/shared/api/sessionEvents";

const account = "/accounts/acme";
const apiPath = account + "/card-holders";
const directory = "/app" + account + "/cardholders";
const cardholder: Cardholder = {
    id: "c1",
    user: { id: "u1", firstName: "Jane", lastName: "Smith", email: "jane@example.com" },
    status: "active",
    billingAddressLine1: "Main Street",
    billingAddressLine2: "Suite 2",
    billingCity: "San Francisco",
    billingState: "CA",
    billingCountry: "US",
    billingPostalCode: "94111",
    createdAt: "2026-01-01T10:00:00",
};
const member = { id: "membership", user: cardholder.user, effectiveDisplayName: "Jane at Acme" };

function page(items: unknown[], page = 1, totalPages = 1) {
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
    handle: (request: Request, url: URL) => Response | Promise<Response> | undefined,
    allowed = true,
    userId: string | null = "admin",
) {
    const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
        const request = input as Request;
        const url = new URL(request.url);
        url.pathname = url.pathname.replace(/^\/api(?=\/)/, "");
        if (url.pathname === account + "/permissions")
            return Response.json(
                allowed ? ["account.cardholders.manage", "account.members.manage"] : [],
            );
        if (url.pathname === account + "/onboarding") return Response.json({ status: "COMPLETED" });
        if (url.pathname === account)
            return Response.json({
                id: "acme",
                firstName: "Acme",
                country: "US",
                owner: { id: "owner" },
            });
        return (await handle(request, url)) ?? Response.json({}, { status: 404 });
    });
    const store = createAppStore();
    if (userId) {
        store.dispatch(
            sessionReceived({
                id: userId,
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
    } else {
        store.dispatch(sessionEnded());
    }
    render(
        <Provider store={store}>
            <MemoryRouter initialEntries={[path]}>
                <App />
            </MemoryRouter>
        </Provider>,
    );
    return fetch;
}

describe("account cardholders", () => {
    it.each(["", "/new", "/c1", "/c1/cards"])("guards the cardholder route %s", async (suffix) => {
        const fetch = mount(directory + suffix, () => undefined, false);
        await screen.findByRole("heading", { name: "Acme" });
        expect(screen.queryByRole("link", { name: "Cardholders" })).not.toBeInTheDocument();
        expect(
            fetch.mock.calls.some(([request]) => (request as Request).url.includes(apiPath)),
        ).toBe(false);
    });

    it("keeps the cards tab behind the cards permission", async () => {
        const fetch = mount(directory + "/c1/cards", (_request, url) => {
            if (url.pathname === apiPath + "/c1") return Response.json(cardholder);
        });

        const tabs = within(await screen.findByRole("navigation", { name: "Cardholders" }));
        expect(tabs.getByRole("link", { name: "Details" })).toHaveAttribute("aria-current", "page");
        expect(tabs.queryByRole("link", { name: "Cards" })).not.toBeInTheDocument();
        expect(screen.queryByText("Account member", { exact: false })).not.toBeInTheDocument();
        expect(
            fetch.mock.calls.some(([request]) =>
                new URL((request as Request).url).pathname.endsWith(account + "/cards"),
            ),
        ).toBe(false);
    });

    it("copies the formatted billing address and email without empty address lines", async () => {
        const user = userEvent.setup();
        mount(directory + "/c1", (_request, url) => {
            if (url.pathname === apiPath + "/c1")
                return Response.json({ ...cardholder, billingAddressLine2: null });
        });

        const header = (await screen.findByRole("heading", { name: "Jane Smith" })).closest(
            "header",
        )!;
        expect(within(header).getByText("Active")).toBeVisible();
        expect(screen.getByText("United States")).toBeVisible();
        await user.click(screen.getByRole("button", { name: "Copy address" }));
        expect(await navigator.clipboard.readText()).toBe(
            "Main Street\nSan Francisco, CA 94111\nUnited States",
        );
        await user.click(screen.getByRole("button", { name: "Copy email address" }));
        expect(await navigator.clipboard.readText()).toBe(cardholder.user.email);
    });

    it("links to the account member by membership ID and display name", async () => {
        const user = userEvent.setup();
        const memberPath = `${account}/members/${member.id}`;
        mount(directory + "/c1", (_request, url) => {
            if (url.pathname === apiPath + "/c1") return Response.json({ ...cardholder, member });
            if (url.pathname === memberPath)
                return Response.json({
                    ...member,
                    account: { owner: { id: "owner" } },
                    role: "MEMBER",
                });
            if (url.pathname === `${memberPath}/cards`) return page([]);
        });

        const link = await screen.findByRole("link", { name: "Jane at Acme" });
        expect(link).toHaveAttribute("href", `/app${memberPath}`);
        await user.click(link);
        expect(await screen.findByRole("heading", { name: "Jane at Acme" })).toBeInTheDocument();
    });

    it("lists account cardholders, filters results, and restores the list when returning", async () => {
        const user = userEvent.setup();
        const queries: URL[] = [];
        mount("/app" + account, (_request, url) => {
            if (url.pathname === apiPath) {
                queries.push(url);
                return page([cardholder], Number(url.searchParams.get("page")), 2);
            }
            if (url.pathname === apiPath + "/c1") return Response.json(cardholder);
        });

        await user.click(await screen.findByRole("link", { name: "Cardholders" }));
        const table = await screen.findByRole("table", { name: "Cardholders" });
        await within(table).findByRole("link", { name: "Jane Smith" });
        await user.selectOptions(screen.getByRole("combobox", { name: "Status" }), "active");
        await user.type(screen.getByRole("searchbox"), "Jane");
        await waitFor(() => expect(queries.at(-1)?.searchParams.get("search")).toBe("Jane"));
        await user.click(within(table).getByRole("button", { name: "Country" }));
        await waitFor(() =>
            expect(queries.at(-1)?.searchParams.get("sortBy")).toBe("billingCountry"),
        );
        await waitFor(() => expect(screen.getByRole("button", { name: "Next" })).toBeEnabled());
        await user.click(screen.getByRole("button", { name: "Next" }));
        await waitFor(() => expect(queries.at(-1)?.searchParams.get("page")).toBe("2"));

        await user.click(await screen.findByRole("link", { name: "Jane Smith" }));
        await screen.findByRole("heading", { name: "Jane Smith" });
        expect(screen.getByText("Suite 2")).toBeInTheDocument();
        await user.click(screen.getByRole("link", { name: "Back to cardholders" }));
        expect(await screen.findByRole("searchbox")).toHaveValue("Jane");
        expect(screen.getByRole("combobox", { name: "Status" })).toHaveValue("active");
        await waitFor(() => expect(screen.getByRole("button", { name: "Previous" })).toBeEnabled());
        expect(queries.at(-1)?.searchParams.get("page")).toBe("2");
    });

    it("creates a cardholder with their own billing address, birth date, and consent", async () => {
        const user = userEvent.setup();
        const submit = vi.fn();
        const memberQueries: URL[] = [];
        mount(
            directory,
            async (request, url) => {
                if (url.pathname === apiPath) return page([]);
                if (url.pathname === account + "/members") {
                    memberQueries.push(url);
                    return page([member]);
                }
                if (url.pathname === "/card-holder/create") {
                    submit(request.method, await request.json());
                    return Response.json(cardholder);
                }
                if (url.pathname === apiPath + "/c1") return Response.json(cardholder);
                return Response.json({}, { status: 404 });
            },
            true,
            member.user.id,
        );

        await user.click(await screen.findByRole("link", { name: "Create cardholder" }));
        await screen.findByRole("radio", { name: "Jane at Acme" });
        await user.type(screen.getByRole("searchbox"), "Jane");
        await waitFor(() => expect(memberQueries.at(-1)?.searchParams.get("search")).toBe("Jane"));
        await user.click(await screen.findByRole("radio", { name: "Jane at Acme" }));
        const create = await screen.findByRole("button", { name: "Create cardholder" });
        await user.type(screen.getByRole("textbox", { name: "Street address" }), " Main Street ");
        await user.type(screen.getByRole("textbox", { name: /apartment, suite/i }), "Suite 2");
        await user.type(screen.getByRole("textbox", { name: "City" }), "San Francisco");
        await user.type(screen.getByRole("textbox", { name: "State or region" }), "CA");
        await user.type(screen.getByRole("textbox", { name: "Postal code" }), "94111");
        await user.selectOptions(screen.getByRole("combobox", { name: "Country" }), "US");
        await user.type(screen.getByLabelText("Date of birth"), "1990-05-16");
        await user.click(create);
        expect(submit).not.toHaveBeenCalled();
        await user.click(screen.getByRole("checkbox", { name: /I agree/ }));
        await user.click(create);
        await screen.findByRole("heading", { name: "Jane Smith" });
        expect(submit).toHaveBeenCalledWith("POST", {
            accountId: "acme",
            userId: "u1",
            addressLine1: "Main Street",
            addressLine2: "Suite 2",
            city: "San Francisco",
            state: "CA",
            country: "US",
            postalCode: "94111",
            dateOfBirth: "1990-05-16",
            acceptsIssuingTerms: true,
        });
    });

    it("generates a setup link for another member without collecting that member's consent", async () => {
        const user = userEvent.setup();
        const fetch = mount(directory + "/new", (request, url) => {
            if (url.pathname === account + "/members") return page([member]);
            if (url.pathname === apiPath + "/invitations/u1" && request.method === "POST") {
                return Response.json({ token: "invitation-token" });
            }
        });

        await user.click(await screen.findByRole("radio", { name: "Jane at Acme" }));
        await user.click(screen.getByRole("button", { name: "Create setup link" }));
        expect(await screen.findByRole("textbox", { name: "Cardholder setup link" })).toHaveValue(
            `${window.location.origin}/app${account}/cardholder-setup#invitation-token`,
        );
        expect(screen.queryByLabelText("Date of birth")).not.toBeInTheDocument();
        expect(
            fetch.mock.calls.some(([request]) =>
                (request as Request).url.endsWith("/card-holder/create"),
            ),
        ).toBe(false);
    });

    it("lets the invited member create their own cardholder with the setup link", async () => {
        const user = userEvent.setup();
        const submit = vi.fn();
        mount(
            `/app${account}/cardholder-setup#invitation-token`,
            async (request, url) => {
                if (url.pathname === "/auth/login")
                    return Response.json({
                        ...member.user,
                        roles: ["USER"],
                        phoneNumber: null,
                        isActivated: true,
                        createdAt: "",
                        updatedAt: "",
                    });
                if (url.pathname === "/card-holder/create") {
                    submit(await request.json());
                    return Response.json(cardholder);
                }
                return Response.json({}, { status: 404 });
            },
            false,
            null,
        );

        await user.type(await screen.findByLabelText("Email address"), member.user.email);
        await user.type(screen.getByLabelText("Password"), "Example-password1!");
        await user.click(screen.getByRole("button", { name: /sign in/i }));
        await user.type(
            await screen.findByRole("textbox", { name: "Street address" }),
            "Main Street",
        );
        await user.type(screen.getByRole("textbox", { name: "City" }), "San Francisco");
        await user.type(screen.getByRole("textbox", { name: "State or region" }), "CA");
        await user.type(screen.getByRole("textbox", { name: "Postal code" }), "94111");
        await user.selectOptions(screen.getByRole("combobox", { name: "Country" }), "US");
        await user.type(screen.getByLabelText("Date of birth"), "1990-05-16");
        await user.click(screen.getByRole("checkbox", { name: /I agree/ }));
        await user.click(screen.getByRole("button", { name: "Create cardholder" }));
        await waitFor(() =>
            expect(submit).toHaveBeenCalledWith(
                expect.objectContaining({
                    accountId: "acme",
                    userId: member.user.id,
                    dateOfBirth: "1990-05-16",
                    acceptsIssuingTerms: true,
                    invitation: "invitation-token",
                }),
            ),
        );
        await screen.findByRole("heading", { name: "Acme" });
    });

    it("updates the billing address and status, then removes the cardholder", async () => {
        const user = userEvent.setup();
        let current: Cardholder | undefined = cardholder;
        const mutations: unknown[] = [];
        mount(directory + "/c1", async (request, url) => {
            if (url.pathname === apiPath) return page(current ? [current] : []);
            if (url.pathname === apiPath + "/c1" && current) return Response.json(current);
            if (url.pathname === apiPath + "/c1/edit") {
                const body = await request.json();
                mutations.push([request.method, body]);
                current = {
                    ...cardholder,
                    status: body.status,
                    billingAddressLine1: body.billingAddress.line1,
                };
                return Response.json(current);
            }
            if (url.pathname === apiPath + "/c1/delete") {
                mutations.push(request.method);
                current = undefined;
                return new Response(null, { status: 204 });
            }
            return Response.json({}, { status: 404 });
        });

        const edit = await screen.findByRole("button", { name: "Edit cardholder" });
        expect(
            screen.getByRole("heading", { name: "Jane Smith" }).closest("header"),
        ).toContainElement(edit);
        await user.click(edit);
        const form = within(screen.getByRole("dialog", { name: "Edit cardholder" }));
        await user.selectOptions(form.getByRole("combobox", { name: "Status" }), "inactive");
        const street = form.getByRole("textbox", { name: "Street address" });
        await user.clear(street);
        await user.type(street, "New Street");
        await user.click(form.getByRole("button", { name: "Save changes" }));
        await screen.findByText("New Street");
        expect(screen.getByText("Inactive")).toBeInTheDocument();

        await user.click(screen.getByRole("button", { name: "Actions" }));
        await user.click(screen.getByRole("menuitem", { name: "Remove cardholder" }));
        const confirm = within(screen.getByRole("alertdialog", { name: "Remove cardholder" }));
        await user.click(confirm.getByRole("button", { name: "Remove cardholder" }));
        await screen.findByText("No cardholders found.");
        expect(mutations).toEqual([
            [
                "PATCH",
                {
                    status: "inactive",
                    billingAddress: {
                        line1: "New Street",
                        line2: "Suite 2",
                        city: "San Francisco",
                        state: "CA",
                        country: "US",
                        postalCode: "94111",
                    },
                },
            ],
            "POST",
        ]);
    });
});
