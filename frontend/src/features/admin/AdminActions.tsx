import { useEffect, useRef, useState } from "react";
import { useStore } from "react-redux";
import { useRecordFormat } from "@/features/records/recordFormat";
import { getApiError } from "@/shared/api/apiError";
import { requestOutsideCache } from "@/shared/api/baseApi";
import { useI18n } from "@/shared/i18n/useI18n";
import { useNotify } from "@/shared/lib/notifications";
import { Button } from "@/shared/ui/button";
import { Dialog } from "@/shared/ui/dialog";
import { listFieldClass } from "@/shared/ui/server-list";
import { useAdminAccess } from "./access";
import { AdminTable } from "./AdminTable";
import { UserLink } from "./company";

const paths = {
    "admin.sessions.revoke": "revoke-sessions",
    "admin.users.suspend": "suspend",
    "admin.users.reactivate": "reactivate",
    "admin.cards.freeze": "freeze",
} as const;
type Action = keyof typeof paths;
const reasons = [
    "SECURITY_INCIDENT",
    "CUSTOMER_REQUEST",
    "RISK_REVIEW",
    "REVIEW_COMPLETED",
] as const;
type Entry = {
    id: string;
    action:
        | Action
        | "admin.subscriptions.write"
        | "admin.invoices.retry"
        | "admin.entitlements.write"
        | "admin.plans.write";
    actorId: string;
    createdAt: string;
    operatorReason: (typeof reasons)[number] | "CATALOG_UPDATE" | "BILLING_CORRECTION";
    outcome: "SUCCESS" | "DENIED" | "FAILED" | "UNCERTAIN" | "ACCEPTED";
};

export function ActionHistory({ id }: { id: string }) {
    const { t, date } = useRecordFormat();
    return (
        <section className="space-y-3">
            <h2 className="font-semibold">{t("admin.history")}</h2>
            <AdminTable<Entry>
                local
                endpoint={"/admin/actions/" + id}
                label={t("admin.history")}
                empty={t("audit.empty")}
                defaultSort={{ sortBy: "createdAt", sortDirection: "desc" }}
                stackedOrder={["action", "outcome", "actor", "when", "reason"]}
                columns={[
                    { id: "action", label: t("audit.action"), render: (row) => t(row.action) },
                    {
                        id: "outcome",
                        label: t("admin.status"),
                        render: (row) => t(`admin.outcome.${row.outcome}`),
                    },
                    {
                        id: "reason",
                        label: t("team.reason"),
                        render: (row) => t(`admin.reason.${row.operatorReason}`),
                    },
                    {
                        id: "actor",
                        label: t("audit.actor"),
                        render: (row) => <UserLink id={row.actorId} />,
                    },
                    {
                        id: "when",
                        label: t("audit.when"),
                        sortBy: "createdAt",
                        render: (row) => date(row.createdAt),
                    },
                ]}
            />
        </section>
    );
}

export function AdminActions({
    id,
    target,
    endpoint,
    actions,
    refresh,
}: {
    id: string;
    target: string;
    endpoint: string;
    actions: Action[];
    refresh: () => void;
}) {
    const { can, deny } = useAdminAccess();
    const store = useStore();
    const notify = useNotify();
    const { t } = useI18n();
    const [selected, select] = useState<Action>();
    const [busy, setBusy] = useState(false);
    const pending = useRef<AbortController | null>(null);
    const allowed = actions.filter(can);
    useEffect(() => () => pending.current?.abort(), []);

    async function confirm(action: Action, reason: string) {
        if (pending.current || !reason || !allowed.includes(action)) return;
        const controller = new AbortController();
        pending.current = controller;
        setBusy(true);
        select(undefined);
        try {
            await requestOutsideCache(
                {
                    url: endpoint + "/" + paths[action],
                    method: "POST",
                    body: { reason },
                },
                store,
                controller,
            );
            if (controller.signal.aborted) return;
            notify({ tone: "success", message: t(`${action}.done`) });
        } catch (error) {
            const { status, code, message } = getApiError(error, t);
            if (controller.signal.aborted || code === "MFA_CANCELLED") return;
            if (status === 403) return deny(error);
            const uncertain =
                typeof status !== "number" || (status >= 500 && code !== "CARD_FREEZE_REJECTED");
            notify({
                tone: "error",
                message: uncertain
                    ? t(
                          action === "admin.cards.freeze"
                              ? "admin.checkStripe"
                              : "admin.checkHistory",
                      )
                    : message,
            });
        } finally {
            pending.current = null;
            setBusy(false);
        }
        refresh();
    }

    return (
        <>
            {allowed.length > 0 && (
                <div className="flex flex-wrap gap-3">
                    {allowed.map((action) => (
                        <Button
                            key={action}
                            disabled={busy}
                            variant="secondary"
                            onClick={() => select(action)}
                        >
                            {t(action)}
                        </Button>
                    ))}
                    {busy && <span role="status">{t("common.wait")}</span>}
                </div>
            )}
            {selected && allowed.includes(selected) && (
                <Dialog
                    alert
                    title={t(selected)}
                    description={t(`${selected}.impact`)}
                    onClose={() => select(undefined)}
                >
                    <p className="my-4 text-sm font-medium wrap-anywhere">
                        {target}
                        <span className="block text-xs text-muted-foreground">{id}</span>
                    </p>
                    <form
                        onSubmit={(event) => {
                            event.preventDefault();
                            void confirm(
                                selected,
                                String(new FormData(event.currentTarget).get("reason") ?? ""),
                            );
                        }}
                    >
                        <label className="block space-y-2 text-sm">
                            <span>{t("team.reason")}</span>
                            <select
                                className={listFieldClass}
                                required
                                defaultValue=""
                                name="reason"
                            >
                                <option value="" disabled>
                                    {t("admin.selectReason")}
                                </option>
                                {reasons.map((reason) => (
                                    <option key={reason} value={reason}>
                                        {t(`admin.reason.${reason}`)}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <div className="mt-5 flex flex-wrap justify-end gap-2">
                            <Button variant="secondary" onClick={() => select(undefined)}>
                                {t("mfa.cancel")}
                            </Button>
                            <Button type="submit">{t(selected)}</Button>
                        </div>
                    </form>
                </Dialog>
            )}
            {can("admin.actions.read") && <ActionHistory id={id} />}
        </>
    );
}
