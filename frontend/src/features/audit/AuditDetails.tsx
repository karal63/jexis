import * as Dialog from "@radix-ui/react-dialog";
import { ArrowRight, X } from "lucide-react";
import { useAuditFormat } from "./auditFormat";
import { useI18n } from "@/shared/i18n/useI18n";
import type { AuditEntry, AuditEvent } from "./auditApi";

export function ChangeSummary({ entry }: { entry: AuditEvent }) {
    const { t, changes } = useAuditFormat(entry);
    const first = changes[0];
    if (!first) return <>—</>;
    return (
        <span className="inline-flex max-w-56 flex-wrap items-center gap-1.5 wrap-anywhere @3xl/list:justify-end">
            {first.key.startsWith("limit.") && (
                <span className="text-xs text-muted-foreground">{first.field}</span>
            )}
            {first.before != null && <span className="text-muted-foreground">{first.before}</span>}
            {first.before != null && first.after != null && (
                <ArrowRight size={14} aria-hidden="true" />
            )}
            <span className="font-medium text-foreground">{first.after}</span>
            {changes.length > 1 && (
                <span className="text-xs text-muted-foreground">
                    {t("audit.more", { count: changes.length - 1 })}
                </span>
            )}
        </span>
    );
}

export function AuditResource({ entry }: { entry: AuditEvent }) {
    const { t, transferAmount, direction } = useAuditFormat(entry);
    return (
        <span className="inline-flex max-w-36 flex-col wrap-anywhere @3xl/list:max-w-52">
            <span className="font-medium text-foreground">{entry.resourceName}</span>
            <span className="text-xs text-muted-foreground">
                {direction ?? t(`audit.resource.${entry.resourceType}`)}
                {transferAmount && ` · ${transferAmount}`}
            </span>
        </span>
    );
}

export function AuditDetails({ entry }: { entry: AuditEntry }) {
    const { t } = useI18n();
    const action = t(`audit.action.${entry.action}`);
    return (
        <Dialog.Root>
            <Dialog.Trigger className="cursor-pointer text-left font-semibold text-brand-leaf underline-offset-4 hover:underline focus-visible:outline-ring">
                {action}
                <span className="sr-only"> · {entry.resourceName}</span>
            </Dialog.Trigger>
            <AuditDetailsContent entry={entry} />
        </Dialog.Root>
    );
}

export function AuditDetailsContent({ entry }: { entry: AuditEvent }) {
    const { t, locale } = useI18n();
    const { changes, transferAmount, direction } = useAuditFormat(entry);
    const meta = entry.metadata;
    const references = {
        requestId: meta?.requestId,
        bankAccountId: meta?.bankAccountId,
        replacementId: meta?.replacementId,
        eventId: entry.id,
    } as const;
    const action = t(`audit.action.${entry.action}`);
    const date = new Date(entry.createdAt).toLocaleString(locale, {
        dateStyle: "long",
        timeStyle: "long",
    });
    return (
        <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
            <Dialog.Content className="fixed inset-y-0 right-0 z-50 w-full max-w-md overflow-y-auto border-l bg-card p-6 text-foreground shadow-xl motion-safe:animate-in motion-safe:slide-in-from-right">
                <div className="flex items-center justify-between gap-3">
                    <Dialog.Title className="font-display text-xl font-bold">{action}</Dialog.Title>
                    <Dialog.Close
                        aria-label={t("audit.close")}
                        className="rounded-md p-2 hover:bg-muted focus-visible:outline-ring"
                    >
                        <X size={18} aria-hidden="true" />
                    </Dialog.Close>
                </div>
                <Dialog.Description className="mt-1 text-sm text-muted-foreground">
                    {date}
                </Dialog.Description>
                <dl className="my-6 space-y-5 text-sm wrap-anywhere">
                    <div>
                        <dt className="text-muted-foreground">{t("audit.actor")}</dt>
                        <dd className="font-medium">{entry.actorName}</dd>
                        {entry.actorId && (
                            <dd className="mt-1 font-mono text-xs text-muted-foreground">
                                {entry.actorId}
                            </dd>
                        )}
                    </div>
                    <div>
                        <dt className="text-muted-foreground">
                            {t(`audit.resource.${entry.resourceType}`)}
                        </dt>
                        <dd className="font-medium">{entry.resourceName}</dd>
                        {entry.resourceId && entry.resourceName !== entry.resourceId && (
                            <dd className="mt-1 font-mono text-xs text-muted-foreground">
                                {entry.resourceId}
                            </dd>
                        )}
                    </div>
                    {transferAmount && (
                        <div>
                            <dt className="text-muted-foreground">
                                {direction ?? t("audit.amount")}
                            </dt>
                            <dd className="font-medium">{transferAmount}</dd>
                        </div>
                    )}
                    {meta?.role && (
                        <div>
                            <dt className="text-muted-foreground">{t("team.role")}</dt>
                            <dd className="font-medium">{t(`team.role.${meta.role}`)}</dd>
                        </div>
                    )}
                    {meta?.wallet && (
                        <div>
                            <dt className="text-muted-foreground">{t("audit.resource.WALLET")}</dt>
                            <dd className="font-medium">{meta.wallet}</dd>
                        </div>
                    )}
                    {meta?.reason && (
                        <div>
                            <dt className="text-muted-foreground">{t("audit.reason")}</dt>
                            <dd className="font-medium">{t(`cards.reason.${meta.reason}`)}</dd>
                        </div>
                    )}
                </dl>
                {changes.map((change) => (
                    <section key={change.key} className="mb-5">
                        <h2 className="mb-2 text-sm font-semibold">{change.field}</h2>
                        <dl className="grid gap-3 rounded-xl border bg-muted/30 p-4 text-sm wrap-anywhere">
                            {change.before != null && (
                                <div>
                                    <dt className="text-xs text-muted-foreground">
                                        {t("audit.before")}
                                    </dt>
                                    <dd className="mt-1">{change.before}</dd>
                                </div>
                            )}
                            {change.after != null && (
                                <div className="[&:not(:first-child)]:border-t [&:not(:first-child)]:pt-3">
                                    <dt className="text-xs text-muted-foreground">
                                        {t("audit.after")}
                                    </dt>
                                    <dd className="mt-1 font-semibold">{change.after}</dd>
                                </div>
                            )}
                        </dl>
                    </section>
                ))}
                <dl className="space-y-3 text-xs text-muted-foreground">
                    {(Object.keys(references) as (keyof typeof references)[]).map(
                        (key) =>
                            references[key] && (
                                <div key={key}>
                                    <dt>{t(`audit.${key}`)}</dt>
                                    <dd className="mt-1 font-mono wrap-anywhere text-foreground">
                                        {references[key]}
                                    </dd>
                                </div>
                            ),
                    )}
                </dl>
            </Dialog.Content>
        </Dialog.Portal>
    );
}
