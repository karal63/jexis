import { useContext, useEffect, useRef, useState } from "react";
import { useStore } from "react-redux";
import { useAppDispatch, useAppSelector } from "@/app/hooks";
import { AdminAccess } from "@/features/admin/access";
import { baseApi, requestOutsideCache } from "@/shared/api/baseApi";
import { getApiError } from "@/shared/api/apiError";

export const categories = [
    "ACCOUNT",
    "CARDS",
    "PAYMENTS",
    "BILLING",
    "TECHNICAL",
    "OTHER",
] as const;
export const statuses = [
    "OPEN",
    "IN_PROGRESS",
    "WAITING_FOR_CUSTOMER",
    "RESOLVED",
    "REOPENED",
] as const;
export type Status = (typeof statuses)[number];
export type Ticket = {
    id: string;
    subject: string | null;
    category: (typeof categories)[number];
    status: Status;
    unread: boolean;
    createdAt: string;
    updatedAt: string;
};
export type Conversation = {
    ticket: Ticket;
    requester: string | null;
    revision: number;
    entries: {
        revision: number;
        kind: "CUSTOMER" | "SUPPORT" | "CLAIMED" | "RETURNED" | "STATUS";
        body: string | null;
        status: Status;
        createdAt: string;
    }[];
};

export const endpoint = (agent: boolean) => (agent ? "/admin/tickets" : "/support/tickets");
export const directory = (agent: boolean) => (agent ? "/admin/tickets" : "/app/support");

const api = baseApi.enhanceEndpoints({ addTagTypes: ["TicketAlerts"] }).injectEndpoints({
    endpoints: (builder) => ({
        ticketAlerts: builder.query<
            { unread: number; unassigned: number },
            { agent: boolean; generation: number }
        >({
            query: ({ agent }) => ({ url: endpoint(agent) + "/alerts", cache: "no-store" }),
            keepUnusedDataFor: 0,
            providesTags: ["TicketAlerts"],
        }),
    }),
});

export function useTicketAlerts(agent: boolean) {
    const generation = useAppSelector((state) => state.session.generation);
    const result = api.useTicketAlertsQuery(
        { agent, generation },
        {
            refetchOnFocus: true,
            refetchOnReconnect: true,
            pollingInterval: 30000,
            skipPollingIfUnfocused: true,
        },
    );
    return result.currentData;
}

export function useTicketAction() {
    const store = useStore();
    const dispatch = useAppDispatch();
    const access = useContext(AdminAccess);
    const controller = useRef<AbortController | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>();
    useEffect(() => () => controller.current?.abort(), []);

    async function run<T = void>(
        url: string,
        method: "POST" | "PATCH",
        body: unknown,
        success: (value: T) => void,
        refresh?: () => void,
    ) {
        if (controller.current) return;
        const request = new AbortController();
        controller.current = request;
        setBusy(true);
        setError(undefined);
        try {
            const value = await requestOutsideCache<T>({ url, method, body }, store, request);
            if (!request.signal.aborted) {
                dispatch(api.util.invalidateTags(["TicketAlerts"]));
                success(value);
            }
        } catch (failure) {
            if (request.signal.aborted) return;
            const { status } = getApiError(failure);
            if (status === 403 && access) access.deny(failure);
            else {
                setError(failure);
                if (status === 404 || status === 409) refresh?.();
            }
        } finally {
            controller.current = null;
            setBusy(false);
        }
    }
    return { busy, error, run };
}

// Only mark the revision actually displayed in a visible tab.
export function useReadReceipt(url: string, thread?: Conversation) {
    const store = useStore();
    const dispatch = useAppDispatch();
    useEffect(() => {
        if (!thread?.ticket.unread) return;
        const controller = new AbortController();
        function mark() {
            if (document.hidden) return;
            document.removeEventListener("visibilitychange", mark);
            void requestOutsideCache(
                { url: url + "/read", method: "PATCH", body: { revision: thread?.revision } },
                store,
                controller,
            ).then(
                () => dispatch(api.util.invalidateTags(["TicketAlerts"])),
                () => {
                    // A failed receipt remains unread and is retried on the next poll.
                },
            );
        }
        document.addEventListener("visibilitychange", mark);
        mark();
        return () => {
            document.removeEventListener("visibilitychange", mark);
            controller.abort();
        };
    }, [dispatch, store, url, thread]);
}
