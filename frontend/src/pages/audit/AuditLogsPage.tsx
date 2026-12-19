import { useParams } from "react-router-dom";
import { auditActions, useAccountAuditQuery, type AuditEntry } from "@/features/audit/auditApi";
import { AuditDetails, ChangeSummary } from "@/features/audit/AuditDetails";
import { useI18n } from "@/shared/i18n/useI18n";
import { useServerList, type ListColumn, type ListOptions } from "@/shared/lib/useServerList";
import { ServerList } from "@/shared/ui/server-list";

export default function AuditLogsPage() {
    const { t, locale } = useI18n();
    const { accountId = "" } = useParams();
    const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
    const columns: ListColumn<AuditEntry>[] = [
        {
            id: "createdAt",
            label: t("audit.when"),
            sortBy: "createdAt",
            render: (entry) => (
                <time dateTime={entry.createdAt} className="text-muted-foreground">
                    {date.format(new Date(entry.createdAt))}
                </time>
            ),
        },
        {
            id: "actor",
            label: t("audit.actor"),
            render: (entry) => (
                <span className="wrap-anywhere">
                    <span
                        aria-hidden="true"
                        className="block text-xs font-medium text-foreground @3xl/list:hidden"
                    >
                        {t("audit.actor")}{" "}
                    </span>
                    {entry.actorName}
                </span>
            ),
        },
        {
            id: "action",
            label: t("audit.action"),
            render: (entry) => <AuditDetails entry={entry} />,
        },
        {
            id: "member",
            label: t("audit.member"),
            render: (entry) => (
                <span className="inline-block max-w-36 wrap-anywhere @3xl/list:max-w-none">
                    <span
                        aria-hidden="true"
                        className="block text-xs font-medium text-foreground @3xl/list:hidden"
                    >
                        {t("audit.member")}
                    </span>
                    {entry.resourceName}
                </span>
            ),
        },
        {
            id: "changes",
            label: t("audit.changes"),
            render: (entry) => <ChangeSummary entry={entry} />,
        },
    ];
    const filters: ListOptions<AuditEntry>["filters"] = [
        { name: "actor", label: t("audit.actor") },
        {
            name: "action",
            label: t("audit.action"),
            options: auditActions.map((value) => ({ value, label: t(`audit.action.${value}`) })),
        },
        {
            name: "resourceType",
            label: t("audit.resourceType"),
            options: [{ value: "MEMBER", label: t("audit.member") }],
        },
        { name: "from", label: t("audit.from"), type: "date" },
        { name: "to", label: t("audit.to"), type: "date" },
    ];
    const list = useServerList({
        columns,
        filters,
        defaultSort: { sortBy: "createdAt", sortDirection: "desc" },
    });
    const result = useAccountAuditQuery(
        { accountId, params: list.query },
        { refetchOnMountOrArgChange: true },
    );
    return (
        <section className="space-y-5">
            <header>
                <h1 className="font-display text-2xl font-bold tracking-tight">
                    {t("audit.title")}
                </h1>
                <p className="mt-1 text-sm text-muted-foreground">{t("audit.description")}</p>
            </header>
            <ServerList
                label={t("audit.title")}
                columns={columns}
                filters={filters}
                state={list}
                result={result}
                searchPlaceholder={t("audit.search")}
                empty={t("audit.empty")}
                stackedOrder={["action", "createdAt", "actor", "member", "changes"]}
            />
        </section>
    );
}
