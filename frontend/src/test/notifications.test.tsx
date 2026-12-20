import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import App from "@/app/App";
import { createAppStore } from "@/app/store";
import { sessionReceived } from "@/features/auth/model/sessionSlice";
import type { InboxItem } from "@/features/notifications/notificationsApi";

const event: InboxItem["event"] = {
    id: null,
    resourceId: null,
    actorId: null,
    actorType: "USER",
    actorName: "Alex Lee",
    resourceType: "MEMBER",
    resourceName: "Sam Jones",
    action: "MEMBER_ROLE_CHANGED",
    createdAt: "2026-03-29T18:15:00Z",
    changes: { role: { before: "ADMIN", after: "MEMBER" } },
};

function mount(route = "audit-logs", failFirst = false) {
    const requests: Request[] = [];
    const items: InboxItem[] = [
        { id: "n1", readAt: null, event },
        {
            id: "n2",
            readAt: null,
            event: {
                ...event,
                action: "CARD_FROZEN",
                resourceType: "CARD",
                resourceName: "Visa •• 1234",
                changes: { status: { before: "active", after: "inactive" } },
            },
        },
    ];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
        const request = input as Request;
        const url = new URL(request.url);
        const path = url.pathname.split("/accounts/acme")[1];
        const page = (rows: InboxItem[]) =>
            Response.json({
                items: rows,
                page: 1,
                pageSize: 20,
                totalPages: 1,
                totalItems: rows.length,
            });
        if (path === "/permissions")
            return Response.json(route === "audit-logs" ? ["account.audit.view"] : []);
        if (path === "/onboarding") return Response.json({ status: "COMPLETED" });
        if (path === "")
            return Response.json({ id: "acme", firstName: "Acme", owner: { id: "owner" } });
        if (path === "/audit-logs") return page([]);
        if (path?.startsWith("/notifications")) requests.push(request);
        if (path === "/notifications/unread-count")
            return Response.json({ count: items.filter((item) => !item.readAt).length });
        if (path === "/notifications") {
            if (failFirst) {
                failFirst = false;
                return Response.json({}, { status: 500 });
            }
            return page(
                items.filter((item) => url.searchParams.get("unread") !== "true" || !item.readAt),
            );
        }
        if (request.method === "PATCH") {
            for (const item of items) {
                if (
                    path === "/notifications/read-all" ||
                    path === "/notifications/" + item.id + "/read"
                )
                    item.readAt = new Date().toISOString();
            }
            return new Response(null, { status: 204 });
        }
        return Response.json({}, { status: 404 });
    });
    const store = createAppStore();
    store.dispatch(
        sessionReceived({
            id: "sam",
            firstName: "Sam",
            lastName: "Jones",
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
            <MemoryRouter initialEntries={["/app/accounts/acme/" + route]}>
                <App />
            </MemoryRouter>
        </Provider>,
    );
    return requests;
}

describe("company notifications", () => {
    it("loads the preview on demand, opens a change and updates the badge", async () => {
        const requests = mount();
        const bell = await screen.findByRole("button", { name: "Notifications, 2 unread" });
        expect(requests).toHaveLength(1);
        expect(requests[0].headers.get("X-Jexis-Activity")).toBe("background");
        await userEvent.click(bell);
        const preview = await screen.findByRole("button", { name: /Changed role.*Sam Jones/ });
        expect(new URL(requests[1].url).searchParams.get("pageSize")).toBe("5");
        await userEvent.click(preview);
        const drawer = within(await screen.findByRole("dialog", { name: "Changed role" }));
        expect(drawer.getByText("Alex Lee")).toBeInTheDocument();
        expect(drawer.getByText("Before")).toBeInTheDocument();
        expect(drawer.queryByText("Event ID")).toBeNull();
        await userEvent.keyboard("{Escape}");
        await waitFor(() => expect(bell).toHaveAccessibleName("Notifications, 1 unread"));
        expect(requests.some((r) => r.method === "PATCH" && r.url.endsWith("/n1/read"))).toBe(true);
    });

    it("navigates from the preview to the full inbox", async () => {
        mount();
        await userEvent.click(
            await screen.findByRole("button", { name: "Notifications, 2 unread" }),
        );
        await userEvent.click(await screen.findByRole("link", { name: "View all notifications" }));
        expect(await screen.findByRole("table", { name: "Notifications" })).toBeVisible();
        expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("lets a member filter personal history and keeps details open after reading", async () => {
        const requests = mount("notifications?page=2");
        const latest = () =>
            new URL(
                requests
                    .filter((r) => new URL(r.url).pathname.endsWith("/notifications"))
                    .at(-1)!.url,
            ).searchParams;
        await screen.findByRole("button", { name: /Changed role.*Sam Jones/ });
        expect(screen.queryByRole("link", { name: "Audit logs" })).toBeNull();
        expect(latest().get("page")).toBe("2");
        await userEvent.click(screen.getByRole("button", { name: "Filters" }));
        const toolbar = within(screen.getByRole("search", { name: "Notifications" }));
        expect(toolbar.queryByRole("option", { name: "Subscription" })).toBeNull();
        await userEvent.selectOptions(
            toolbar.getByRole("combobox", { name: "Read status" }),
            "true",
        );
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
        await userEvent.type(toolbar.getByRole("searchbox"), "Sam");
        await waitFor(() =>
            expect(Object.fromEntries(latest())).toMatchObject({
                page: "1",
                unread: "true",
                search: "Sam",
                action: "MEMBER_ROLE_CHANGED",
                resourceType: "MEMBER",
                from: new Date(2026, 2, 29).toISOString(),
                to: new Date(2026, 2, 30).toISOString(),
            }),
        );
        await userEvent.click(
            await screen.findByRole("button", { name: /Changed role.*Sam Jones/ }),
        );
        const drawer = await screen.findByRole("dialog", { name: "Changed role" });
        await waitFor(() =>
            expect(screen.queryByText("Changed role", { selector: "button" })).toBeNull(),
        );
        expect(drawer).toBeVisible();
        await userEvent.keyboard("{Escape}");
        expect(screen.queryByRole("button", { name: /Changed role.*Sam Jones/ })).toBeNull();
        await userEvent.click(toolbar.getByRole("button", { name: "Clear filters" }));
        await waitFor(() => expect(latest().has("search")).toBe(false));
        expect(latest().has("unread")).toBe(false);
    });

    it("recovers from a failed preview and marks all notifications as read", async () => {
        mount("audit-logs", true);
        const bell = await screen.findByRole("button", { name: "Notifications, 2 unread" });
        await userEvent.click(bell);
        await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
        await screen.findByText("Froze card");
        await userEvent.click(screen.getByRole("button", { name: "Mark all as read" }));
        await waitFor(() => expect(bell).toHaveAccessibleName("Notifications"));
        await waitFor(() =>
            expect(screen.getByRole("button", { name: "Mark all as read" })).toBeDisabled(),
        );
    });
});
