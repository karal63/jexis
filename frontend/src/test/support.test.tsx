import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import App from "@/app/App";
import { createAppStore } from "@/app/store";
import { sessionReceived } from "@/features/auth/model/sessionSlice";

const id = "1e29613a-b5dd-45df-8701-4d24b9144567";
const createdAt = "2026-03-20T14:00:00Z";
const ticket = {
    id,
    createdAt,
    updatedAt: createdAt,
    category: "CARDS",
    subject: "Delivery estimate",
    status: "OPEN",
    unread: false,
};
const entry = {
    revision: 1,
    kind: "CUSTOMER",
    status: "OPEN",
    body: "Where is my card?",
    createdAt,
};
const grants = [
    "admin.console.access",
    ...["queue", "read", "claim", "reply", "status"].map((key) => "admin.tickets." + key),
];
const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function mount(path: string, handle: (req: Request, url: URL) => Response, permissions = grants) {
    const store = createAppStore();
    store.dispatch(
        sessionReceived({
            id: "user",
            firstName: "Sam",
            lastName: "Test",
            email: "sam@example.com",
            phoneNumber: null,
            roles: [path.startsWith("/admin") ? "SUPPORT" : "USER"],
            isActivated: true,
            createdAt,
            updatedAt: createdAt,
        }),
    );
    const requests: Request[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
        const req = input as Request;
        const url = new URL(req.url);
        if (url.pathname === "/api/admin/permissions") return json(permissions);
        if (url.pathname.endsWith("/alerts")) return json({ unread: 1, unassigned: 2 });
        requests.push(req);
        return handle(req, url);
    });
    render(
        <Provider store={store}>
            <MemoryRouter initialEntries={[path]}>
                <App />
            </MemoryRouter>
        </Provider>,
    );
    return { requests, store };
}

describe("customer support", () => {
    it("opens unread assignments from the badge and resolves the reviewed revision", async () => {
        let resolved = false;
        const { requests } = mount("/admin/tickets", (req, url) => {
            if (req.method === "PATCH") {
                resolved = true;
                return new Response(null, { status: 200 });
            }
            if (url.pathname.endsWith(id))
                return json({
                    ticket: { ...ticket, status: resolved ? "RESOLVED" : "IN_PROGRESS" },
                    revision: resolved ? 5 : 4,
                    entries: [entry],
                });
            const items =
                url.searchParams.get("queue") === "MINE" ? [{ ...ticket, unread: true }] : [];
            return json({ items, pages: 1, total: items.length });
        });
        await userEvent.click(await screen.findByRole("link", { name: /Ticket inbox · Unread 1/ }));
        await userEvent.click(await screen.findByRole("link", { name: ticket.subject }));
        expect(requests.some((req) => req.url.includes("queue=MINE&unread=true"))).toBe(true);
        await userEvent.click(await screen.findByRole("button", { name: "Resolve ticket" }));
        await screen.findByRole("button", { name: "Reopen ticket" });
        expect(screen.queryByRole("button", { name: "Send reply" })).toBeNull();
        expect(await requests.find((req) => req.url.endsWith("/status"))!.json()).toEqual({
            revision: 4,
            status: "RESOLVED",
        });
    });

    it("creates a categorized request without storing the conversation in Redux", async () => {
        const { requests, store } = mount("/app/support", (req, url) => {
            if (req.method === "POST") return json({ id }, 201);
            return url.pathname.endsWith(id)
                ? json({ ticket, revision: 1, entries: [entry] })
                : json({ items: [], pages: 0, total: 0 });
        });
        await userEvent.click(await screen.findByRole("link", { name: "New ticket" }));
        expect(screen.getByRole("button", { name: "Submit ticket" })).toBeDisabled();
        await userEvent.selectOptions(screen.getByRole("combobox", { name: "Category" }), "CARDS");
        await userEvent.type(screen.getByRole("textbox", { name: "Subject" }), ticket.subject);
        await userEvent.type(screen.getByRole("textbox", { name: /Message/ }), entry.body);
        await userEvent.click(screen.getByRole("button", { name: "Submit ticket" }));
        await screen.findByText(entry.body);
        const create = requests.find((r) => r.method === "POST")!;
        expect(new URL(create.url).pathname).toBe("/api/support/tickets");
        expect(await create.json()).toEqual({
            subject: ticket.subject,
            category: "CARDS",
            message: entry.body,
        });
        expect(JSON.stringify(store.getState())).not.toContain(entry.body);
    });

    it("acknowledges the displayed revision and lets a customer reopen a resolved conversation", async () => {
        let reopened = false;
        const { requests } = mount("/app/support/" + id, (req) => {
            if (req.method === "PATCH") return new Response(null, { status: 204 });
            if (req.method === "POST") {
                reopened = true;
                return new Response(null, { status: 200 });
            }
            return json({
                ticket: {
                    ...ticket,
                    status: reopened ? "REOPENED" : "RESOLVED",
                    unread: !reopened,
                },
                revision: reopened ? 4 : 3,
                entries: [
                    entry,
                    { ...entry, kind: "SUPPORT", revision: 2, body: "It is on its way." },
                    { ...entry, revision: 3, kind: "STATUS", body: null, status: "RESOLVED" },
                ],
            });
        });
        await screen.findByText("It is on its way.");
        await waitFor(() => expect(requests.some((req) => req.url.endsWith("/read"))).toBe(true));
        expect(await requests.find((req) => req.url.endsWith("/read"))!.json()).toEqual({
            revision: 3,
        });
        await userEvent.type(screen.getByRole("textbox", { name: /Message/ }), "Still missing");
        await userEvent.click(screen.getByRole("button", { name: "Reopen and reply" }));
        await screen.findByText("Reopened");
        expect(await requests.find((req) => req.url.endsWith("/replies"))!.json()).toEqual({
            message: "Still missing",
        });
    });

    it("keeps the queue private, filters by reference and handles a lost claim", async () => {
        let claimed = false;
        const { requests } = mount("/admin", (req) => {
            if (req.method === "POST") {
                claimed = true;
                return json({ code: "TICKET_CHANGED" }, 409);
            }
            return json({
                items: claimed ? [] : [{ ...ticket, subject: null }],
                pages: 1,
                total: 1,
            });
        });
        await screen.findByText("#1E29613A");
        expect(screen.queryByText(ticket.subject)).toBeNull();
        await userEvent.selectOptions(screen.getByRole("combobox", { name: "Category" }), "CARDS");
        await userEvent.type(screen.getByRole("searchbox"), "1e29613a");
        await waitFor(() =>
            expect(requests.some((r) => r.headers.get("X-Jexis-Search") === "1e29613a")).toBe(true),
        );
        const latest = new URL(requests.at(-1)!.url);
        expect(latest.searchParams.get("category")).toBe("CARDS");
        expect(latest.searchParams.get("queue")).toBe("UNASSIGNED");
        expect(latest.search).not.toContain("1e29613a");
        await userEvent.click(await screen.findByRole("button", { name: "Claim ticket" }));
        await screen.findByText(/The ticket has changed/);
        await screen.findByText("No matching records.");
        expect(requests.some((r) => r.url.endsWith(id))).toBe(false);
    });

    it("claims a ticket, sends an agent response and returns it with the latest revision", async () => {
        let revision = 2;
        const { requests } = mount("/admin/tickets", (req, url) => {
            if (url.pathname.endsWith("/replies")) revision++;
            if (req.method === "POST") return new Response(null, { status: 200 });
            if (url.pathname.endsWith(id))
                return json({
                    ticket: {
                        ...ticket,
                        status: revision === 2 ? "IN_PROGRESS" : "WAITING_FOR_CUSTOMER",
                    },
                    revision,
                    entries: [entry],
                    requester: "sam-123",
                });
            return json({ items: [{ ...ticket, subject: null }], pages: 1, total: 1 });
        });
        await userEvent.click(await screen.findByRole("button", { name: "Claim ticket" }));
        await screen.findByText("Customer ID sam-123");
        await userEvent.type(
            screen.getByRole("textbox", { name: /Message/ }),
            "Please confirm delivery",
        );
        await userEvent.click(screen.getByRole("button", { name: "Send reply" }));
        await screen.findByText("Waiting for customer");
        expect(await requests.find((r) => r.url.endsWith("/replies"))!.json()).toEqual({
            revision: 2,
            message: "Please confirm delivery",
        });
        await userEvent.click(screen.getByRole("button", { name: "Return to queue" }));
        await screen.findByRole("button", { name: "Claim ticket" });
        expect(await requests.find((r) => r.url.endsWith("/return"))!.json()).toEqual({
            revision: 3,
        });
        expect(screen.queryByText(entry.body)).toBeNull();
    });
});
