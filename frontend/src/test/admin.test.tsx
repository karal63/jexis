import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { MemoryRouter, useLocation } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import App from "@/app/App";
import { createAppStore } from "@/app/store";
import { sessionReceived } from "@/features/auth/model/sessionSlice";
import { sessionEnded } from "@/shared/api/sessionEvents";

const grants = ["admin.console.access", "admin.users.read"];
const person = {
    id: "80a6d378-92fc-4dc7-8a26-170c00c364e4",
    publicId: "sam-lee-481",
    firstName: "Sam",
    lastName: "Lee",
    email: "s***@example.org",
    phoneNumber: null,
    isActivated: true,
    isDeleted: false,
    createdAt: "2026-03-20T14:00:00",
    updatedAt: "2026-03-20T14:00:00",
    roles: ["USER"],
};
const actor = {
    ...person,
    id: "operator",
    firstName: "Robin",
    email: "staff@example.org",
    roles: ["ADMIN"],
};
const detail = "/admin/users/" + person.id;
const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function Location() {
    const { pathname, search } = useLocation();
    return <output data-testid="path">{pathname + search}</output>;
}
function mount(path: string, permissions: () => Response, resource?: (req: Request) => Response) {
    const store = createAppStore();
    store.dispatch(sessionReceived(actor));
    const requests: Request[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
        const req = input as Request;
        const url = new URL(req.url);
        if (url.pathname === "/api/admin/permissions") return permissions();
        requests.push(req);
        if (resource) return resource(req);
        if (url.pathname === "/api" + detail) return json(person);
        return json({
            items: [person],
            page: Number(url.searchParams.get("page")),
            pageSize: 20,
            pages: 2,
            total: 21,
        });
    });
    render(
        <Provider store={store}>
            <MemoryRouter initialEntries={[path]}>
                <Location />
                <App />
            </MemoryRouter>
        </Provider>,
    );
    return { store, requests };
}

describe("admin workspace", () => {
    it.each([
        { grants: [], label: "access" },
        { grants: ["admin.console.access"], label: "access" },
        { grants: { code: "ADMIN_2FA_SETUP_REQUIRED" }, label: "Set up two-factor" },
        { grants: { code: "ADMIN_2FA_LOGIN_REQUIRED" }, label: "Sign out and sign back in" },
    ])("blocks a direct user link for $grants", async ({ grants, label }) => {
        const { requests } = mount(detail, () => json(grants, Array.isArray(grants) ? 200 : 403));
        expect(await screen.findByRole("alert")).toHaveTextContent(label);
        expect(requests).toHaveLength(0);
        if (!Array.isArray(grants))
            expect(screen.getByRole("link", { name: "Two-factor authentication" })).toHaveAttribute(
                "href",
                "/app/settings?tab=password",
            );
    });
    it("retries a permissions failure before requesting any customer data", async () => {
        let available = false;
        const { requests } = mount(detail, () => (available ? json(grants) : json({}, 503)));
        expect(await screen.findByRole("alert")).toHaveTextContent("verify");
        expect(requests).toHaveLength(0);
        available = true;
        await userEvent.click(screen.getByRole("button", { name: "Try again" }));
        expect(await screen.findByRole("heading", { name: "Sam Lee" })).toBeVisible();
        expect(requests).toHaveLength(1);
    });
    it("keeps private search, sorting, filters and page on return from details", async () => {
        const { requests, store } = mount("/admin", () => json(grants));
        await screen.findByText(person.publicId);
        await userEvent.type(screen.getByRole("searchbox"), "sam+1@example.org");
        await waitFor(() =>
            expect(requests.at(-1)?.headers.get("X-Jexis-Search")).toBe("sam%2B1%40example.org"),
        );
        await userEvent.selectOptions(
            screen.getByRole("combobox", { name: "Global role" }),
            "USER",
        );
        await userEvent.selectOptions(screen.getByRole("combobox", { name: "Activation" }), "true");
        await userEvent.click(screen.getByRole("button", { name: "Name" }));
        await screen.findByText(person.publicId);
        await userEvent.click(screen.getByRole("button", { name: "Next" }));
        const link = await screen.findByRole("link", { name: /Sam Lee/ });
        const query = new URL(requests.at(-1)!.url).searchParams;
        expect(Object.fromEntries(query)).toEqual({
            role: "USER",
            isActivated: "true",
            sortBy: "lastName",
            sortDirection: "asc",
            page: "2",
            pageSize: "20",
        });
        expect(screen.getByTestId("path").textContent).toBe("/admin/users");
        expect(JSON.stringify(store.getState())).not.toContain("sam+1");
        expect(JSON.stringify(store.getState())).not.toContain(person.email);
        await userEvent.click(link);
        expect(await screen.findByRole("heading", { name: "Sam Lee" })).toBeVisible();
        expect(screen.getByText(person.id)).toBeVisible();
        await userEvent.click(screen.getByRole("link", { name: "Back to users" }));
        await screen.findByText(person.publicId);
        expect(screen.getByRole("searchbox")).toHaveValue("sam+1@example.org");
        expect(new URL(requests.at(-1)!.url).searchParams.get("page")).toBe("2");
        expect(requests.every((req) => new URL(req.url).pathname.startsWith("/api/admin/"))).toBe(
            true,
        );
    });
    it("drops the directory on a forbidden read, then checks the next session independently", async () => {
        let allowed = true;
        const { store } = mount(
            "/admin",
            () => (allowed ? json(grants) : json([], 403)),
            (req) =>
                new URL(req.url).pathname.endsWith("/users")
                    ? json({ items: [person], page: 1, pageSize: 20, pages: 1, total: 1 })
                    : json({}, 403),
        );
        await userEvent.click(await screen.findByRole("link", { name: /Sam Lee/ }));
        expect(await screen.findByRole("alert")).toHaveTextContent("access");
        expect(screen.queryByText(person.email)).toBeNull();
        allowed = false;
        act(() => {
            store.dispatch(sessionReceived({ ...actor, id: "other" }));
        });
        await screen.findByRole("alert");
        expect(screen.queryByText(person.publicId)).toBeNull();
    });
    it("clears an open record on logout and user switching", async () => {
        let allowed = true;
        const { store } = mount(detail, () => (allowed ? json(grants) : json([], 403)));
        await screen.findByText(person.id);
        allowed = false;
        act(() => {
            store.dispatch(sessionReceived({ ...actor, id: "new-session" }));
        });
        expect(screen.queryByText(person.id)).toBeNull();
        await screen.findByRole("alert");
        act(() => {
            store.dispatch(sessionEnded());
        });
        await waitFor(() => expect(screen.getByTestId("path").textContent).toBe("/login"));
        expect(JSON.stringify(store.getState().api.queries)).not.toContain("adminPermissions");
    });
    it("shows filtered empty and retry states", async () => {
        let available = false;
        mount(
            "/admin/users",
            () => json(grants),
            () =>
                available
                    ? json({ items: [], total: 0, pages: 0, page: 1, pageSize: 20 })
                    : json({}, 500),
        );
        await screen.findByRole("alert");
        available = true;
        await userEvent.click(screen.getByRole("button", { name: "Try again" }));
        await screen.findByText("No users yet.");
        await userEvent.type(screen.getByRole("searchbox"), "unknown");
        await screen.findByText("No results match these filters.");
    });
});
