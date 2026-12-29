import { ArrowLeft, ChevronRight, Inbox, Plus, Search } from "lucide-react";
import { useContext, useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useAppSelector } from "@/app/hooks";
import { AdminAccess } from "@/features/admin/access";
import { useRecordFormat } from "@/features/records/recordFormat";
import { getApiError } from "@/shared/api/apiError";
import { usePrivateRead } from "@/shared/api/usePrivateRead";
import { useI18n } from "@/shared/i18n/useI18n";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { LanguageSelect } from "@/shared/ui/language-select";
import { listFieldClass } from "@/shared/ui/server-list";
import {
    categories,
    directory,
    endpoint,
    statuses,
    useTicketAction,
    useTicketAlerts,
    type Ticket,
} from "./ticketApi";
import { NewTicket, Thread } from "./Thread";

export default function Tickets({ agent = false }: { agent?: boolean }) {
    const { ticketId } = useParams();
    const generation = useAppSelector((state) => state.session.generation);
    const { t } = useI18n();
    const [params] = useSearchParams();
    const mine = agent && params.get("queue") === "mine";
    const content = (
        <section key={generation} className="mx-auto max-w-4xl space-y-6">
            {ticketId ? (
                <>
                    <Link
                        to={directory(agent) + (agent ? "?queue=mine" : "")}
                        className="inline-flex items-center gap-2 text-sm font-semibold text-brand-leaf hover:underline"
                    >
                        <ArrowLeft size={16} aria-hidden />
                        {t(agent ? "tickets.mine" : "tickets.title")}
                    </Link>
                    {!agent && ticketId === "new" ? (
                        <NewTicket />
                    ) : /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(ticketId) ? (
                        <Thread key={ticketId} id={ticketId} agent={agent} />
                    ) : (
                        <p role="alert">{t("api.TICKET_NOT_FOUND")}</p>
                    )}
                </>
            ) : (
                <TicketList key={String(mine)} agent={agent} mine={mine} />
            )}
        </section>
    );
    if (agent) return content;
    return (
        <main className="min-h-dvh px-4 pb-14 sm:px-8">
            <header className="mx-auto mb-10 flex max-w-4xl items-center justify-between border-b py-5">
                <Link
                    to="/app"
                    className="inline-flex items-center gap-2 text-sm font-semibold hover:underline"
                >
                    <ArrowLeft size={16} aria-hidden />
                    {t("admin.return")}
                </Link>
                <LanguageSelect hideLabel />
            </header>
            {content}
        </main>
    );
}

type Page = { items: Ticket[]; pages: number; total: number };

function TicketList({ agent, mine }: { agent: boolean; mine: boolean }) {
    const { t, date } = useRecordFormat();
    const access = useContext(AdminAccess);
    const navigate = useNavigate();
    const queue = agent && !mine;
    const alerts = useTicketAlerts(agent);
    const [filters, setFilters] = useSearchParams();
    const unread = !queue && filters.get("unread") === "true";
    const action = useTicketAction();
    const [category, setCategory] = useState("");
    const [status, setStatus] = useState("");
    const [page, setPage] = useState(1);
    const [search, setSearch] = useState("");
    const [term, setTerm] = useState("");
    useEffect(() => {
        const timer = window.setTimeout(() => {
            setTerm(search.trim());
            setPage(1);
        }, 300);
        return () => window.clearTimeout(timer);
    }, [search]);
    const params = new URLSearchParams({ page: String(page) });
    if (agent) params.set("queue", mine ? "MINE" : "UNASSIGNED");
    if (unread) params.set("unread", "true");
    if (category) params.set("category", category);
    if (status) params.set("status", status);
    const {
        currentData: data,
        refetch,
        error,
        isFetching,
    } = usePrivateRead<Page>(endpoint(agent) + "?" + params, term, 30000, access?.deny);
    const searchLabel = t(queue ? "tickets.referenceSearch" : "tickets.search");

    return (
        <>
            <div className="flex flex-wrap items-center justify-between gap-4">
                <h1 className="font-display text-3xl font-bold tracking-tight">
                    {t(agent ? "tickets.inbox" : "tickets.title")}
                </h1>
                {!agent && (
                    <Button to="/app/support/new">
                        <Plus size={16} aria-hidden />
                        {t("tickets.new")}
                    </Button>
                )}
            </div>
            {agent && (
                <nav className="flex flex-wrap gap-5 border-b text-sm font-semibold">
                    {[false, true].map((assigned) => {
                        const count = assigned ? alerts?.unread : alerts?.unassigned;
                        return (
                            <Link
                                key={String(assigned)}
                                to={directory(true) + (assigned ? "?queue=mine" : "")}
                                aria-current={mine === assigned ? "page" : undefined}
                                className={cn(
                                    "flex items-center gap-2 border-b-2 pb-3",
                                    mine === assigned
                                        ? "border-brand-leaf text-brand-leaf"
                                        : "border-transparent text-muted-foreground",
                                )}
                            >
                                {t(assigned ? "tickets.mine" : "tickets.unassigned")}
                                {!!count && (
                                    <span className="rounded-full bg-accent px-2 py-0.5 text-xs">
                                        {assigned ? t("tickets.unreadCount", { count }) : count}
                                    </span>
                                )}
                            </Link>
                        );
                    })}
                </nav>
            )}
            <p className="text-sm text-muted-foreground">
                {t(queue ? "tickets.privacy" : agent ? "tickets.assignedHelp" : "tickets.personal")}
            </p>
            <div className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr]">
                <label className="relative">
                    <Search
                        size={16}
                        className="absolute top-2.5 left-3 text-muted-foreground"
                        aria-hidden
                    />
                    <input
                        type="search"
                        className={cn(listFieldClass, "pl-9")}
                        aria-label={searchLabel}
                        placeholder={searchLabel}
                        value={search}
                        maxLength={160}
                        onChange={(event) => setSearch(event.target.value)}
                    />
                </label>
                <select
                    className={listFieldClass}
                    aria-label={t("tickets.category")}
                    value={category}
                    onChange={(event) => {
                        setCategory(event.target.value);
                        setPage(1);
                    }}
                >
                    <option value="">{t("tickets.allCategories")}</option>
                    {categories.map((value) => (
                        <option key={value} value={value}>
                            {t(`tickets.${value}`)}
                        </option>
                    ))}
                </select>
                <select
                    className={listFieldClass}
                    aria-label={t("tickets.status")}
                    value={status}
                    onChange={(event) => {
                        setStatus(event.target.value);
                        setPage(1);
                    }}
                >
                    <option value="">{t("tickets.allStatuses")}</option>
                    {statuses
                        .filter((value) => !queue || value === "OPEN" || value === "REOPENED")
                        .map((value) => (
                            <option key={value} value={value}>
                                {t(`tickets.${value}`)}
                            </option>
                        ))}
                </select>
            </div>
            {!queue && (
                <label className="flex items-center gap-2 text-sm text-muted-foreground">
                    <input
                        type="checkbox"
                        className="size-4 accent-brand-green"
                        checked={unread}
                        onChange={(event) => {
                            const next = new URLSearchParams(filters);
                            if (event.target.checked) next.set("unread", "true");
                            else next.delete("unread");
                            setFilters(next, { replace: true });
                            setPage(1);
                        }}
                    />
                    {t("tickets.onlyUnread")}
                    {!!alerts?.unread && (
                        <span className="rounded-full bg-accent px-2 text-xs font-semibold">
                            {alerts.unread}
                        </span>
                    )}
                </label>
            )}
            {!!action.error && (
                <p role="alert" className="text-sm text-danger">
                    {getApiError(action.error, t).message}
                </p>
            )}
            {!!error && (
                <div role="alert">
                    {getApiError(error, t).message}{" "}
                    <Button size="small" variant="secondary" onClick={refetch}>
                        {t("session.retry")}
                    </Button>
                </div>
            )}
            {isFetching && <p role="status">{t("route.loading")}</p>}
            {data && (
                <>
                    {!data.items.length ? (
                        <div
                            role="status"
                            className="grid justify-items-center gap-3 rounded-xl border border-dashed py-14 text-sm text-muted-foreground"
                        >
                            <Inbox aria-hidden size={24} />
                            {t(
                                term || category || status || unread
                                    ? "admin.nothingFound"
                                    : queue
                                      ? "tickets.emptyQueue"
                                      : "tickets.empty",
                            )}
                        </div>
                    ) : (
                        <ul className="divide-y overflow-hidden rounded-xl border bg-card">
                            {data.items.map((ticket) => {
                                const path = directory(agent) + "/" + ticket.id;
                                const reference = "#" + ticket.id.slice(0, 8).toUpperCase();
                                return (
                                    <li
                                        key={ticket.id}
                                        className="relative flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-sm hover:bg-muted/50"
                                    >
                                        <div className="min-w-0 flex-1 basis-52 space-y-1.5">
                                            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                                                {!queue && (
                                                    <span className="font-mono">{reference}</span>
                                                )}
                                                {t(`tickets.${ticket.category}`)}
                                                {ticket.unread && (
                                                    <strong className="text-brand-leaf">
                                                        {t("tickets.unread")}
                                                    </strong>
                                                )}
                                            </div>
                                            {queue ? (
                                                <strong className="block font-mono">
                                                    {reference}
                                                </strong>
                                            ) : (
                                                <Link
                                                    className="block font-semibold wrap-anywhere after:absolute after:inset-0"
                                                    to={path}
                                                >
                                                    {ticket.subject}
                                                </Link>
                                            )}
                                            <p className="text-xs text-muted-foreground">
                                                {t(queue ? "tickets.created" : "tickets.updated", {
                                                    date: date(
                                                        queue ? ticket.createdAt : ticket.updatedAt,
                                                    ),
                                                })}
                                            </p>
                                        </div>
                                        <span className="rounded-md bg-accent px-2.5 py-1 text-xs font-medium text-accent-foreground">
                                            {t(`tickets.${ticket.status}`)}
                                        </span>
                                        {queue ? (
                                            access?.can("admin.tickets.claim") && (
                                                <Button
                                                    size="small"
                                                    disabled={action.busy}
                                                    onClick={() =>
                                                        void action.run(
                                                            path + "/claim",
                                                            "POST",
                                                            undefined,
                                                            () => navigate(path),
                                                            refetch,
                                                        )
                                                    }
                                                >
                                                    {t("tickets.claim")}
                                                </Button>
                                            )
                                        ) : (
                                            <ChevronRight
                                                size={16}
                                                aria-hidden
                                                className="text-muted-foreground"
                                            />
                                        )}
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                    {(data.pages > 1 || page > 1) && (
                        <nav className="flex items-center justify-between gap-2 text-xs">
                            <Button
                                variant="secondary"
                                size="small"
                                disabled={page === 1}
                                onClick={() => setPage(page - 1)}
                            >
                                {t("accounts.previous")}
                            </Button>
                            {t("accounts.page", { page, total: data.pages })}
                            <Button
                                variant="secondary"
                                size="small"
                                disabled={page >= data.pages}
                                onClick={() => setPage(page + 1)}
                            >
                                {t("accounts.next")}
                            </Button>
                        </nav>
                    )}
                </>
            )}
        </>
    );
}
