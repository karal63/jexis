import { useParams } from "react-router-dom";
import { RefreshCw } from "lucide-react";
import { Button } from "@/shared/ui/button";
import {
    auditResources,
    auditActions,
    useAccountAuditQuery,
    type AuditEntry,
} from "@/features/audit/auditApi";
import { AuditDetails, AuditResource, ChangeSummary } from "@/features/audit/AuditDetails";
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
                    {entry.actorType === "STRIPE" ? (
                        <span className="inline-flex rounded-md bg-accent px-2 py-1 text-xs font-medium text-accent-foreground">
                            Stripe
                        </span>
                    ) : (
                        entry.actorName
                    )}
                </span>
            ),
        },
        {
            id: "action",
            label: t("audit.action"),
            render: (entry) => <AuditDetails entry={entry} />,
        },
        {
            id: "resource",
            label: t("audit.resource"),
            render: (entry) => <AuditResource entry={entry} />,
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
            options: auditResources.map((value) => ({
                value,
                label: t(`audit.resource.${value}`),
            })),
        },
        {
            name: "actorType",
            label: t("audit.source"),
            options: [
                { value: "USER", label: t("audit.user") },
                { value: "STRIPE", label: "Stripe" },
            ],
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
            <header className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1">
                <h1 className="font-display text-2xl font-bold tracking-tight">
                    {t("audit.title")}
                </h1>
                <Button
                    size="small"
                    variant="secondary"
                    disabled={result.isFetching}
                    onClick={() => void result.refetch()}
                >
                    <RefreshCw size={14} aria-hidden="true" />
                    {t("audit.refresh")}
                </Button>
                <p className="col-span-2 text-sm text-muted-foreground">{t("audit.description")}</p>
            </header>
            <ServerList
                label={t("audit.title")}
                columns={columns}
                filters={filters}
                state={list}
                result={result}
                searchPlaceholder={t("audit.search")}
                empty={t("audit.empty")}
                stackedOrder={["action", "createdAt", "actor", "resource", "changes"]}
            />
        </section>
    );
}
