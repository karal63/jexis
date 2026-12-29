import { useContext, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Send } from "lucide-react";
import { AdminAccess } from "@/features/admin/access";
import { useRecordFormat } from "@/features/records/recordFormat";
import { getApiError } from "@/shared/api/apiError";
import { usePrivateRead } from "@/shared/api/usePrivateRead";
import { useI18n } from "@/shared/i18n/useI18n";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { listFieldClass } from "@/shared/ui/server-list";
import {
    categories,
    directory,
    endpoint,
    useReadReceipt,
    useTicketAction,
    type Conversation,
    type Status,
} from "./ticketApi";

function MessageField({ value, setValue }: { value: string; setValue: (message: string) => void }) {
    const { t } = useI18n();
    return (
        <label className="block space-y-2 text-sm font-semibold">
            <span>{t("tickets.message")}</span>
            <textarea
                required
                value={value}
                onChange={(event) => setValue(event.target.value)}
                rows={5}
                maxLength={4000}
                className={cn(listFieldClass, "block resize-y py-3 font-normal")}
            />
            <span className="flex justify-between gap-4 text-xs font-normal text-muted-foreground">
                <span>{t("tickets.safety")}</span>
                <span>{value.length}/4000</span>
            </span>
        </label>
    );
}

export function NewTicket() {
    const { t } = useI18n();
    const navigate = useNavigate();
    const action = useTicketAction();
    const [subject, setSubject] = useState("");
    const [message, setMessage] = useState("");
    const [category, setCategory] = useState("");
    return (
        <>
            <h1 className="font-display text-3xl font-bold tracking-tight">{t("tickets.new")}</h1>
            <form
                className="space-y-5 rounded-xl border bg-card p-5 sm:p-7"
                onSubmit={(event) => {
                    event.preventDefault();
                    void action.run<{ id: string }>(
                        endpoint(false),
                        "POST",
                        { subject: subject.trim(), category, message: message.trim() },
                        ({ id }) => navigate(directory(false) + "/" + id, { replace: true }),
                    );
                }}
            >
                <label className="block space-y-2 text-sm font-semibold">
                    <span>{t("tickets.category")}</span>
                    <select
                        required
                        value={category}
                        onChange={(event) => setCategory(event.target.value)}
                        className={cn(listFieldClass, "block h-11 font-normal")}
                    >
                        <option value="">{t("tickets.select")}</option>
                        {categories.map((value) => (
                            <option key={value} value={value}>
                                {t(`tickets.${value}`)}
                            </option>
                        ))}
                    </select>
                </label>
                <label className="block space-y-2 text-sm font-semibold">
                    <span>{t("tickets.subject")}</span>
                    <input
                        required
                        maxLength={160}
                        value={subject}
                        onChange={(event) => setSubject(event.target.value)}
                        className={cn(listFieldClass, "block h-11 font-normal")}
                    />
                </label>
                <MessageField value={message} setValue={setMessage} />
                {!!action.error && (
                    <p role="alert" className="text-sm text-danger">
                        {getApiError(action.error, t).message}
                    </p>
                )}
                <div className="flex justify-end gap-3">
                    <Button variant="secondary" to={directory(false)}>
                        {t("team.cancel")}
                    </Button>
                    <Button
                        type="submit"
                        disabled={action.busy || !subject.trim() || !message.trim() || !category}
                    >
                        {t("tickets.submit")}
                    </Button>
                </div>
            </form>
        </>
    );
}

export function Thread({ agent, id }: { agent: boolean; id: string }) {
    const { t, date } = useRecordFormat();
    const access = useContext(AdminAccess);
    const navigate = useNavigate();
    const path = endpoint(agent) + "/" + id;
    const {
        currentData: thread,
        refetch,
        error,
    } = usePrivateRead<Conversation>(path, undefined, 15000, access?.deny);
    const [message, setMessage] = useState("");
    const action = useTicketAction();
    useReadReceipt(path, thread);
    if (error)
        return (
            <div role="alert">
                {getApiError(error, t).message}{" "}
                <Button size="small" variant="secondary" onClick={refetch}>
                    {t("session.retry")}
                </Button>
            </div>
        );
    if (!thread) return <p role="status">{t("route.loading")}</p>;
    const { ticket, revision, requester, entries } = thread;
    const resolved = ticket.status === "RESOLVED";
    const next: Status[] = resolved
        ? ["REOPENED"]
        : ["IN_PROGRESS", "WAITING_FOR_CUSTOMER", "RESOLVED"];
    return (
        <>
            <header className="space-y-3">
                <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                    <span className="font-mono">#{id.slice(0, 8).toUpperCase()}</span>
                    {t(`tickets.${ticket.category}`)}
                    <span className="rounded-md bg-accent px-2.5 py-1 font-semibold text-brand-leaf">
                        {t(`tickets.${ticket.status}`)}
                    </span>
                </div>
                <h1 className="font-display text-2xl font-bold wrap-anywhere sm:text-3xl">
                    {ticket.subject}
                </h1>
                {requester && (
                    <p className="text-sm text-muted-foreground">
                        {t("tickets.requester", { requester })}
                    </p>
                )}
            </header>
            {agent && (
                <div className="flex flex-wrap items-center gap-2 border-y py-3">
                    {access?.can("admin.tickets.status") &&
                        next
                            .filter((status) => status !== ticket.status)
                            .map((status) => (
                                <Button
                                    size="small"
                                    variant="secondary"
                                    key={status}
                                    disabled={action.busy}
                                    onClick={() =>
                                        void action.run(
                                            path + "/status",
                                            "PATCH",
                                            { revision, status },
                                            refetch,
                                            refetch,
                                        )
                                    }
                                >
                                    {t(`tickets.set.${status}`)}
                                </Button>
                            ))}
                    {!resolved && access?.can("admin.tickets.claim") && (
                        <Button
                            size="small"
                            variant="secondary"
                            disabled={action.busy}
                            onClick={() =>
                                void action.run(
                                    path + "/return",
                                    "POST",
                                    { revision },
                                    () => navigate(directory(true), { replace: true }),
                                    refetch,
                                )
                            }
                        >
                            {t("tickets.return")}
                        </Button>
                    )}
                </div>
            )}
            <ol aria-label={t("tickets.history")} aria-live="polite" className="space-y-4">
                {entries.map((entry) => {
                    const staff = entry.kind === "SUPPORT";
                    const mine = staff === agent;
                    return entry.body ? (
                        <li
                            key={entry.revision}
                            className={cn(
                                "max-w-[92%] space-y-2 rounded-xl border p-4 sm:max-w-[82%] sm:px-5",
                                mine ? "ml-auto border-transparent bg-accent" : "bg-card",
                            )}
                        >
                            <div className="flex flex-wrap justify-between gap-2 text-xs">
                                <strong>
                                    {t(
                                        staff
                                            ? "tickets.staff"
                                            : agent
                                              ? "tickets.customer"
                                              : "tickets.you",
                                    )}
                                </strong>
                                <time className="text-muted-foreground" dateTime={entry.createdAt}>
                                    {date(entry.createdAt)}
                                </time>
                            </div>
                            <p className="text-sm leading-relaxed wrap-anywhere whitespace-pre-wrap">
                                {entry.body}
                            </p>
                        </li>
                    ) : (
                        <li
                            key={entry.revision}
                            className="text-center text-xs text-muted-foreground"
                        >
                            {t(
                                entry.kind === "CLAIMED"
                                    ? "tickets.claimed"
                                    : entry.kind === "RETURNED"
                                      ? "tickets.returned"
                                      : `tickets.${entry.status}`,
                            )}
                            {" · "}
                            <time dateTime={entry.createdAt}>{date(entry.createdAt)}</time>
                        </li>
                    );
                })}
            </ol>
            {!!action.error && (
                <p role="alert" className="text-sm text-danger">
                    {getApiError(action.error, t).message}
                </p>
            )}
            {(!agent || (!resolved && access?.can("admin.tickets.reply"))) && (
                <form
                    className="space-y-4 border-t pt-5"
                    onSubmit={(event) => {
                        event.preventDefault();
                        const body = agent
                            ? { revision, message: message.trim() }
                            : { message: message.trim() };
                        void action.run(
                            path + "/replies",
                            "POST",
                            body,
                            () => {
                                setMessage("");
                                refetch();
                            },
                            refetch,
                        );
                    }}
                >
                    <MessageField value={message} setValue={setMessage} />
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <p className="text-xs text-muted-foreground">
                            {agent
                                ? t("tickets.waitHelp")
                                : resolved
                                  ? t("tickets.reopenHelp")
                                  : ""}
                        </p>
                        <Button type="submit" disabled={action.busy || !message.trim()}>
                            <Send size={15} aria-hidden />
                            {t(resolved ? "tickets.reopenReply" : "tickets.reply")}
                        </Button>
                    </div>
                </form>
            )}
        </>
    );
}
