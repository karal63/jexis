import { useState } from "react";
import { RefreshCw, TriangleAlert } from "lucide-react";
import { Link } from "react-router-dom";
import { useAdminRead } from "@/features/admin/access";
import { AdminTable } from "@/features/admin/AdminTable";
import { ReadState } from "@/features/admin/company";
import { useRecordFormat } from "@/features/records/recordFormat";
import { useI18n } from "@/shared/i18n/useI18n";

type Job = {
    job:
        | "DisputeSubmissionScheduler.poll"
        | "EmailOutboxScheduler.publish"
        | "InvitationExpiry.expireDue"
        | "ReceivedCreditReconciliation.reconcile";
    status: "SUCCESS" | "FAILED" | "RUNNING" | "WAITING" | "DISABLED";
    startedAt: string | null;
    finishedAt: string | null;
    failures: number;
    lastFailureAt: string | null;
    reason: string | null;
};
type Snapshot = {
    checkedAt: string;
    alerts: ("WEBHOOK" | "JOB" | "BROKER" | "DELIVERY" | "BACKLOG" | "LONG_RUNNING")[];
    recentWebhookFailures: number;
    jobs: Job[];
    outbox: { pending: number; retrying: number; oldest: string | null };
    queued: number | null;
    deadLetters: number | null;
};
type Failure = { id: string; eventType: string; eventId: string; failedAt: string; reason: string };
const interval = 60_000;
const useSnapshot = () => useAdminRead<Snapshot>("/admin/operations", undefined, interval);

export function OperationsNotice() {
    const { t } = useI18n();
    const { currentData, error } = useSnapshot();
    const total = currentData?.alerts.length ?? 0;
    if (!error && !total) return null;
    return (
        <div
            role="alert"
            className="mb-5 rounded-xl bg-danger-bg text-sm font-semibold text-danger"
        >
            <Link to="/admin/operations" className="flex items-center gap-2 p-4 hover:underline">
                <TriangleAlert size={18} aria-hidden />
                {error ? t("operations.unavailable") : t("operations.alerts", { total })}
            </Link>
        </div>
    );
}

function Failures() {
    const { t, date } = useRecordFormat();
    return (
        <AdminTable<Failure>
            endpoint="/admin/operations/webhook-failures"
            pollMs={interval}
            local
            label={t("operations.webhooks")}
            empty={t("operations.empty")}
            defaultSort={{ sortBy: "failedAt", sortDirection: "desc" }}
            stackedOrder={["failedAt", "reason", "eventType", "eventId"]}
            columns={[
                {
                    id: "failedAt",
                    label: t("operations.time"),
                    render: (row) => date(row.failedAt),
                },
                { id: "eventType", label: t("operations.type"), render: (row) => row.eventType },
                {
                    id: "eventId",
                    label: t("operations.id"),
                    render: (row) => <code className="text-xs wrap-anywhere">{row.eventId}</code>,
                },
                { id: "reason", label: t("operations.reason"), render: (row) => row.reason },
            ]}
        />
    );
}

function SnapshotDetails({ data }: { data: Snapshot }) {
    const { t, date } = useRecordFormat();
    const email = [
        [t("operations.pending"), data.outbox.pending],
        [t("operations.retrying"), data.outbox.retrying],
        [t("operations.queued"), data.queued],
        [t("operations.dead"), data.deadLetters],
    ] as const;
    return (
        <>
            <div className="space-y-2">
                {data.alerts.length ? (
                    <section
                        role="alert"
                        className="space-y-2 rounded-xl bg-danger-bg p-5 text-sm text-danger"
                    >
                        <h2 className="flex items-center gap-2 font-semibold">
                            <TriangleAlert size={18} aria-hidden />
                            {t("operations.alerts", { total: data.alerts.length })}
                        </h2>
                        <ul className="list-disc space-y-1 pl-5">
                            {data.alerts.map((code) => (
                                <li key={code}>{t(`operations.alert.${code}`)}</li>
                            ))}
                        </ul>
                    </section>
                ) : (
                    <p className="font-semibold text-brand-leaf">{t("operations.clear")}</p>
                )}
                <p className="text-xs text-muted-foreground">
                    {t("operations.checked", { time: date(data.checkedAt) })}
                </p>
            </div>
            <section className="space-y-3">
                <h2 className="font-display text-xl font-bold">{t("operations.email")}</h2>
                <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    {email.map(([label, count]) => (
                        <div key={label} className="rounded-xl border border-border bg-card p-4">
                            <dt className="text-sm text-muted-foreground">{label}</dt>
                            <dd className="mt-1 text-xl font-semibold tabular-nums">
                                {count ?? t("operations.unknown")}
                            </dd>
                        </div>
                    ))}
                </dl>
                {data.outbox.oldest && (
                    <p className="text-sm text-muted-foreground">
                        {t("operations.oldest", { time: date(data.outbox.oldest) })}
                    </p>
                )}
            </section>
            <section className="space-y-3">
                <h2 className="font-display text-xl font-bold">{t("operations.jobs")}</h2>
                <div className="grid gap-3 lg:grid-cols-2">
                    {data.jobs.map((job) => (
                        <article
                            key={job.job}
                            className="min-w-0 space-y-3 rounded-xl border border-border bg-card p-4 text-sm"
                        >
                            <header className="flex flex-wrap items-center justify-between gap-2">
                                <h3 className="font-semibold">{t(`operations.job.${job.job}`)}</h3>
                                <span
                                    className={
                                        "rounded-full px-2.5 py-1 text-xs font-medium " +
                                        (job.status === "FAILED"
                                            ? "bg-danger-bg text-danger"
                                            : "bg-muted")
                                    }
                                >
                                    {t(`operations.status.${job.status}`)}
                                </span>
                            </header>
                            <dl className="grid grid-cols-2 gap-3">
                                {[
                                    [t("operations.start"), date(job.startedAt)],
                                    [t("operations.end"), date(job.finishedAt)],
                                    [t("operations.failures"), job.failures],
                                    [t("operations.last"), date(job.lastFailureAt)],
                                ].map(([label, value]) => (
                                    <div key={label}>
                                        <dt className="text-xs text-muted-foreground">{label}</dt>
                                        <dd>{value}</dd>
                                    </div>
                                ))}
                            </dl>
                            {job.reason && (
                                <p className="text-xs wrap-anywhere text-muted-foreground">
                                    {t("operations.reason")} ·{" "}
                                    {job.reason === "ITEM_FAILURES"
                                        ? t("operations.partial")
                                        : job.reason}
                                </p>
                            )}
                        </article>
                    ))}
                </div>
            </section>
        </>
    );
}

export default function Operations() {
    const { t } = useI18n();
    const { currentData, error, refetch } = useSnapshot();
    const [version, reload] = useState(0);
    return (
        <section className="space-y-6">
            <header className="flex items-center justify-between gap-3">
                <h1 className="font-display text-3xl font-bold tracking-tight">
                    {t("operations.title")}
                </h1>
                <button
                    type="button"
                    className="rounded-lg border border-border bg-card p-2 hover:bg-accent"
                    aria-label={t("audit.refresh")}
                    onClick={() => {
                        refetch();
                        reload((n) => n + 1);
                    }}
                >
                    <RefreshCw size={16} />
                </button>
            </header>
            {currentData ? (
                <SnapshotDetails data={currentData} />
            ) : (
                <ReadState error={error} refetch={refetch} />
            )}
            <section className="space-y-3">
                <h2 className="font-display text-xl font-bold">{t("operations.webhooks")}</h2>
                {currentData && (
                    <p className="text-sm text-muted-foreground">
                        {t("operations.recent", { total: currentData.recentWebhookFailures })}
                    </p>
                )}
                <Failures key={version} />
            </section>
        </section>
    );
}
