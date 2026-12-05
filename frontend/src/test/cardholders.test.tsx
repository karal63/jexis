import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import App from "@/app/App";
import { createAppStore } from "@/app/store";
import { sessionReceived } from "@/features/auth/model/sessionSlice";
import type { Cardholder } from "@/features/cardholders/cardholdersApi";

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
) {
    const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
        const request = input as Request;
        const url = new URL(request.url);
        url.pathname = url.pathname.replace(/^\/api(?=\/)/, "");
        if (url.pathname === account + "/permissions")
            return Response.json(allowed ? ["account.cardholders.manage"] : []);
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
    store.dispatch(
        sessionReceived({
            id: "admin",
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

describe("account cardholders", () => {
    it.each(["", "/new", "/c1"])("guards the cardholder route %s", async (suffix) => {
        const fetch = mount(directory + suffix, () => undefined, false);
        await screen.findByRole("heading", { name: "Acme" });
        expect(screen.queryByRole("link", { name: "Cardholders" })).not.toBeInTheDocument();
        expect(
            fetch.mock.calls.some(([request]) => (request as Request).url.includes(apiPath)),
        ).toBe(false);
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
        await user.click(screen.getByRole("button", { name: "Next" }));
        await waitFor(() => expect(queries.at(-1)?.searchParams.get("page")).toBe("2"));

        await user.click(await screen.findByRole("link", { name: "Jane Smith" }));
        await screen.findByRole("heading", { name: "Jane Smith" });
        expect(screen.getByText("Suite 2")).toBeInTheDocument();
        await user.click(screen.getByRole("link", { name: "Back to cardholders" }));
        expect(await screen.findByRole("searchbox")).toHaveValue("Jane");
        expect(screen.getByRole("combobox", { name: "Status" })).toHaveValue("active");
        expect(queries.at(-1)?.searchParams.get("page")).toBe("2");
    });

    it("creates a cardholder using the selected member's user ID and billing address", async () => {
        const user = userEvent.setup();
        const submit = vi.fn();
        const memberQueries: URL[] = [];
        mount(directory, async (request, url) => {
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
        });

        await user.click(await screen.findByRole("link", { name: "Create cardholder" }));
        const create = await screen.findByRole("button", { name: "Create cardholder" });
        expect(create).toBeDisabled();
        await user.type(screen.getByRole("searchbox"), "Jane");
        await waitFor(() => expect(memberQueries.at(-1)?.searchParams.get("search")).toBe("Jane"));
        await user.click(await screen.findByRole("radio", { name: "Jane at Acme" }));
        await user.type(screen.getByRole("textbox", { name: "Street address" }), " Main Street ");
        await user.type(screen.getByRole("textbox", { name: /apartment, suite/i }), "Suite 2");
        await user.type(screen.getByRole("textbox", { name: "City" }), "San Francisco");
        await user.type(screen.getByRole("textbox", { name: "State or region" }), "CA");
        await user.type(screen.getByRole("textbox", { name: "Postal code" }), "94111");
        await user.selectOptions(screen.getByRole("combobox", { name: "Country" }), "US");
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
        });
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

        await user.click(await screen.findByRole("button", { name: "Edit cardholder" }));
        const form = within(screen.getByRole("dialog", { name: "Edit cardholder" }));
        await user.selectOptions(form.getByRole("combobox", { name: "Status" }), "inactive");
        const street = form.getByRole("textbox", { name: "Street address" });
        await user.clear(street);
        await user.type(street, "New Street");
        await user.click(form.getByRole("button", { name: "Save changes" }));
        await screen.findByText("New Street");
        expect(screen.getByText("Inactive")).toBeInTheDocument();

        await user.click(screen.getByRole("button", { name: "Remove cardholder" }));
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
