import { useParams } from "react-router-dom";
import { useAccountPermissions } from "@/features/accounts";
import { auditActions, auditResources } from "@/features/audit/auditApi";
import { AuditResource, ChangeSummary } from "@/features/audit/AuditDetails";
import { MarkAllRead } from "@/features/notifications/InboxControls";
import { useNotificationDetails } from "@/features/notifications/useNotificationDetails";
import {
    inboxPolling,
    useNotificationCountQuery,
    useNotificationsQuery,
    type InboxItem,
    type InboxScope,
} from "@/features/notifications/notificationsApi";
import { useRecordFormat } from "@/features/records/recordFormat";
import { useServerList, type ListColumn, type ListOptions } from "@/shared/lib/useServerList";
import { ServerList } from "@/shared/ui/server-list";

export default function NotificationsPage() {
    const { accountId = "" } = useParams();
    const { can } = useAccountPermissions(accountId);
    const audience = can("account.subscription.manage")
        ? "OWNER"
        : can("account.audit.view")
          ? "ADMIN"
          : "MEMBER";
    return <History key={audience} accountId={accountId} audience={audience} />;
}

function History(scope: InboxScope) {
    const { accountId, audience } = scope;
    const owner = audience === "OWNER";
    const manager = audience !== "MEMBER";
    const { t, date } = useRecordFormat();
    const { show, details } = useNotificationDetails(accountId);
    const count = useNotificationCountQuery(scope);
    const columns: ListColumn<InboxItem>[] = [
        {
            id: "action",
            label: t("audit.action"),
            render: (item) => (
                <button
                    type="button"
                    onClick={() => void show(item)}
                    className="cursor-pointer rounded-sm text-left font-semibold text-brand-leaf underline-offset-4 hover:underline focus-visible:outline-ring"
                >
                    {t(`audit.action.${item.event.action}`)}
                    <span className="sr-only"> · {item.event.resourceName}</span>
                </button>
            ),
        },
        {
            id: "status",
            label: t("inbox.status"),
            render: ({ readAt }) =>
                readAt ? (
                    <span className="text-xs text-muted-foreground">{t("inbox.read")}</span>
                ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-accent px-2 py-1 text-xs font-medium text-accent-foreground">
                        <span className="size-1.5 rounded-full bg-brand-green" aria-hidden="true" />
                        {t("inbox.unread")}
                    </span>
                ),
        },
        {
            id: "actor",
            label: t("audit.actor"),
            render: ({ event }) => <span className="wrap-anywhere">{event.actorName}</span>,
        },
        {
            id: "resource",
            label: t("audit.resource"),
            render: ({ event }) => <AuditResource entry={event} />,
        },
        {
            id: "changes",
            label: t("audit.changes"),
            render: ({ event }) => <ChangeSummary entry={event} />,
        },
        {
            id: "createdAt",
            label: t("audit.when"),
            sortBy: "createdAt",
            render: ({ event }) => (
                <time dateTime={event.createdAt} className="text-muted-foreground">
                    {date(event.createdAt)}
                </time>
            ),
        },
    ];
    function visible(name: string) {
        if (name.startsWith("SUBSCRIPTION")) return owner;
        if (name === "ACCOUNT_DELETED" || (name === "MEMBER_REMOVED" && !manager)) return false;
        return manager || name.startsWith("MEMBER") || name.startsWith("CARD");
    }
    const filters: ListOptions<InboxItem>["filters"] = [
        {
            name: "unread",
            label: t("inbox.status"),
            options: [
                { value: "true", label: t("inbox.unread") },
                { value: "false", label: t("inbox.read") },
            ],
        },
        {
            name: "action",
            label: t("audit.action"),
            options: auditActions
                .filter(visible)
                .map((value) => ({ value, label: t(`audit.action.${value}`) })),
        },
        {
            name: "resourceType",
            label: t("audit.resourceType"),
            options: auditResources
                .filter(visible)
                .map((value) => ({ value, label: t(`audit.resource.${value}`) })),
        },
        { name: "from", label: t("audit.from"), type: "date" },
        { name: "to", label: t("audit.to"), type: "date" },
    ];
    const list = useServerList({
        columns,
        filters,
        defaultSort: { sortBy: "createdAt", sortDirection: "desc" },
    });
    const result = useNotificationsQuery({ ...scope, params: list.query }, inboxPolling);
    return (
        <section className="space-y-5">
            <header>
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <h1 className="font-display text-2xl font-bold tracking-tight">
                        {t("inbox.title")}
                    </h1>
                    <MarkAllRead
                        accountId={accountId}
                        disabled={
                            !count.currentData?.count &&
                            !result.currentData?.items.some((item) => !item.readAt)
                        }
                    />
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{t("inbox.description")}</p>
            </header>
            <ServerList
                label={t("inbox.title")}
                columns={columns}
                filters={filters}
                state={list}
                result={result}
                searchPlaceholder={t("inbox.search")}
                empty={t("inbox.empty")}
                stackedOrder={["action", "status", "actor", "createdAt", "resource", "changes"]}
            />
            {details}
        </section>
    );
}
