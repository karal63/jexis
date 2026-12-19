import * as Dialog from "@radix-ui/react-dialog";
import { ArrowRight, X } from "lucide-react";
import { roleLabel } from "@/features/members/memberRoles";
import type { Translator } from "@/shared/i18n/en";
import { useI18n } from "@/shared/i18n/useI18n";
import type { AuditEntry } from "./auditApi";

function values(t: Translator, { changes }: AuditEntry) {
    if ("role" in changes) {
        const { before, after } = changes.role;
        return {
            field: t("team.role"),
            before: before ? roleLabel(t, before) : t("audit.noMembership"),
            after: after ? roleLabel(t, after) : t("audit.noMembership"),
        };
    }
    const { before, after } = changes.displayName;
    return {
        field: t("team.displayName"),
        before: before ?? t("audit.defaultName"),
        after: after ?? t("audit.defaultName"),
    };
}

export function ChangeSummary({ entry }: { entry: AuditEntry }) {
    const { t } = useI18n();
    const { before, after } = values(t, entry);
    return (
        <span className="inline-flex max-w-56 flex-wrap items-center justify-end gap-1.5 wrap-anywhere">
            <span className="text-muted-foreground">{before}</span>
            <ArrowRight size={14} aria-hidden="true" />
            <span className="font-medium text-foreground">{after}</span>
        </span>
    );
}

export function AuditDetails({ entry }: { entry: AuditEntry }) {
    const { t, locale } = useI18n();
    const change = values(t, entry);
    const action = t(`audit.action.${entry.action}`);
    const date = new Date(entry.createdAt).toLocaleString(locale, {
        dateStyle: "long",
        timeStyle: "long",
    });
    return (
        <Dialog.Root>
            <Dialog.Trigger className="cursor-pointer text-left font-semibold text-brand-leaf underline-offset-4 hover:underline focus-visible:outline-ring">
                {action}
                <span className="sr-only"> · {entry.resourceName}</span>
            </Dialog.Trigger>
            <Dialog.Portal>
                <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
                <Dialog.Content className="fixed inset-y-0 right-0 z-50 w-full max-w-md overflow-y-auto border-l bg-card p-6 text-foreground shadow-xl motion-safe:animate-in motion-safe:slide-in-from-right">
                    <div className="flex items-center justify-between gap-3">
                        <Dialog.Title className="font-display text-xl font-bold">
                            {action}
                        </Dialog.Title>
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
                            <dd className="mt-1 font-mono text-xs text-muted-foreground">
                                {entry.actorId}
                            </dd>
                        </div>
                        <div>
                            <dt className="text-muted-foreground">{t("audit.member")}</dt>
                            <dd className="font-medium">{entry.resourceName}</dd>
                            <dd className="mt-1 font-mono text-xs text-muted-foreground">
                                {entry.resourceId}
                            </dd>
                        </div>
                    </dl>
                    <h2 className="mb-3 text-sm font-semibold">{change.field}</h2>
                    <dl className="grid gap-3 rounded-xl border bg-muted/30 p-4 text-sm wrap-anywhere">
                        <div>
                            <dt className="text-xs text-muted-foreground">{t("audit.before")}</dt>
                            <dd className="mt-1">{change.before}</dd>
                        </div>
                        <div className="border-t pt-3">
                            <dt className="text-xs text-muted-foreground">{t("audit.after")}</dt>
                            <dd className="mt-1 font-semibold">{change.after}</dd>
                        </div>
                    </dl>
                    <p className="mt-6 text-xs text-muted-foreground">{t("audit.eventId")}</p>
                    <p className="mt-1 font-mono text-xs wrap-anywhere">{entry.id}</p>
                </Dialog.Content>
            </Dialog.Portal>
        </Dialog.Root>
    );
}
