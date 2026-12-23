import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import App from "@/app/App";
import { createAppStore } from "@/app/store";
import { sessionReceived } from "@/features/auth/model/sessionSlice";
import type { AuditEntry } from "@/features/audit/auditApi";

const entry: AuditEntry = {
    id: "event-1",
    actorId: "user-1",
    actorName: "Sam Lee",
    actorType: "USER",
    action: "MEMBER_ROLE_CHANGED",
    resourceId: "member-2",
    resourceType: "MEMBER",
    resourceName: "Jane Jones",
    changes: { role: { before: "MEMBER", after: "ADMIN" } },
    createdAt: "2026-03-29T18:15:00Z",
};

function mount(entries: AuditEntry[] = [entry]) {
    const requests: URLSearchParams[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
        const url = new URL((input as Request).url);
        const path = url.pathname;
        if (path.endsWith("/permissions")) return Response.json(["account.audit.view"]);
        if (path.endsWith("/onboarding")) return Response.json({ status: "COMPLETED" });
        if (path.endsWith("/accounts/acme"))
            return Response.json({ id: "acme", firstName: "Acme", owner: { id: "owner" } });
        if (path.endsWith("/accounts/acme/audit-logs")) {
            requests.push(url.searchParams);
            return Response.json({
                items: entries,
                page: Number(url.searchParams.get("page")),
                pageSize: 20,
                totalPages: 2,
                totalItems: 21,
            });
        }
        return Response.json({}, { status: 404 });
    });
    const store = createAppStore();
    store.dispatch(
        sessionReceived({
            id: "user",
            firstName: "Sam",
            lastName: "Lee",
            email: "sam@example.com",
            phoneNumber: null,
            roles: ["USER"],
            isActivated: true,
            createdAt: "",
            updatedAt: "",
        }),
    );
    render(
        <Provider store={store}>
            <MemoryRouter initialEntries={["/app/accounts/acme/audit-logs"]}>
                <App />
            </MemoryRouter>
        </Provider>,
    );
    return requests;
}

describe("company audit logs", () => {
    it("uses the audit permission independently and opens historical event details", async () => {
        mount([
            entry,
            {
                ...entry,
                id: "event-2",
                action: "MEMBER_DISPLAY_NAME_CHANGED",
                changes: { displayName: { before: "Jane", after: null } },
            },
        ]);
        const button = await screen.findByRole("button", { name: /Changed role.*Jane Jones/ });
        expect(screen.getByRole("link", { name: "Audit logs" })).toHaveAttribute(
            "href",
            "/app/accounts/acme/audit-logs",
        );
        expect(screen.queryByRole("link", { name: "Team" })).toBeNull();
        await userEvent.click(button);
        const drawer = within(screen.getByRole("dialog", { name: "Changed role" }));
        for (const value of [
            "Sam Lee",
            "Jane Jones",
            "user-1",
            "member-2",
            "event-1",
            "Admin",
            "Before",
            "After",
        ]) {
            expect(drawer.getByText(value)).toBeInTheDocument();
        }
        await userEvent.keyboard("{Escape}");
        expect(screen.queryByRole("dialog")).toBeNull();
        await userEvent.click(screen.getByRole("button", { name: /Changed display name/ }));
        expect(within(screen.getByRole("dialog")).getByText("Profile name")).toBeInTheDocument();
    });

    it("shows all changed limits and their wallet context", async () => {
        mount([
            {
                ...entry,
                action: "CARD_LIMITS_CHANGED",
                resourceType: "CARD",
                resourceName: "Visa •• 1234",
                changes: {
                    "limit.daily": { before: "1000", after: "2500" },
                    "limit.monthly": { before: "10000", after: null },
                },
                metadata: { wallet: "Marketing", currency: "usd" },
            },
        ]);
        await userEvent.click(
            await screen.findByRole("button", { name: /Changed spending limits/ }),
        );
        const drawer = within(screen.getByRole("dialog"));
        for (const value of [
            "Daily",
            "Monthly",
            "$10.00",
            "$25.00",
            "$100.00",
            "No limit",
            "Marketing",
            "Visa •• 1234",
        ]) {
            expect(drawer.getByText(value)).toBeInTheDocument();
        }
    });

    it("distinguishes Stripe activity, preserves minor units and filters by source", async () => {
        const requests = mount([
            {
                ...entry,
                actorId: null,
                actorName: "Stripe",
                actorType: "STRIPE",
                action: "TRANSFER_RETURNED",
                resourceType: "TRANSFER",
                resourceName: "Operations",
                changes: { status: { before: "COMPLETED", after: "RETURNED" } },
                metadata: {
                    amount: "-9007199254740993",
                    currency: "USD",
                    direction: "DEBIT",
                    requestId: "command-id",
                },
            },
        ]);
        await userEvent.click(await screen.findByRole("button", { name: /Returned transfer/ }));
        const drawer = within(screen.getByRole("dialog"));
        for (const value of [
            "Stripe",
            "Withdrawal",
            "$90,071,992,547,409.93",
            "Completed",
            "Returned",
            "command-id",
        ]) {
            expect(drawer.getByText(value)).toBeInTheDocument();
        }
        await userEvent.keyboard("{Escape}");
        await userEvent.click(screen.getByRole("button", { name: "Filters" }));
        await userEvent.selectOptions(screen.getByRole("combobox", { name: "Source" }), "STRIPE");
        await userEvent.selectOptions(
            screen.getByRole("combobox", { name: "Resource type" }),
            "TRANSFER",
        );
        await waitFor(() =>
            expect(Object.fromEntries(requests.at(-1)!)).toMatchObject({
                actorType: "STRIPE",
                resourceType: "TRANSFER",
            }),
        );
        const refresh = screen.getByRole("button", { name: "Refresh" });
        await waitFor(() => expect(refresh).toBeEnabled());
        await userEvent.click(refresh);
        await waitFor(() => expect(requests.length).toBe(4));
    });

    it("paginates, resets the page on filters and sends inclusive local calendar days", async () => {
        const requests = mount();
        const latest = () => requests.at(-1);
        await userEvent.click(await screen.findByRole("button", { name: "Next" }));
        await waitFor(() => expect(latest()?.get("page")).toBe("2"));
        await userEvent.click(screen.getByRole("button", { name: "Filters" }));
        const toolbar = within(screen.getByRole("search", { name: "Audit logs" }));
        await userEvent.type(toolbar.getByPlaceholderText("Performed by"), "Lee");
        await userEvent.selectOptions(
            toolbar.getByRole("combobox", { name: "Action" }),
            "MEMBER_ROLE_CHANGED",
        );
        await userEvent.selectOptions(
            toolbar.getByRole("combobox", { name: "Resource type" }),
            "MEMBER",
        );
        fireEvent.change(toolbar.getByLabelText("From"), { target: { value: "2026-03-29" } });
        fireEvent.change(toolbar.getByLabelText("To"), { target: { value: "2026-03-29" } });
        await userEvent.type(toolbar.getByRole("searchbox"), "Jane");
        await waitFor(() =>
            expect(Object.fromEntries(latest()!)).toMatchObject({
                page: "1",
                pageSize: "20",
                actor: "Lee",
                search: "Jane",
                action: "MEMBER_ROLE_CHANGED",
                resourceType: "MEMBER",
                from: new Date(2026, 2, 29).toISOString(),
                to: new Date(2026, 2, 30).toISOString(),
                sortDirection: "desc",
            }),
        );
        await userEvent.click(toolbar.getByRole("button", { name: "Clear filters" }));
        await waitFor(() => expect(latest()?.has("from")).toBe(false));
        expect(latest()?.has("actor")).toBe(false);
        expect(latest()?.has("search")).toBe(false);
    });
});
