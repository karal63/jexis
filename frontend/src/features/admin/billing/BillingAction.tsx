import { useEffect, useRef, useState, type ReactNode } from "react";
import { useStore } from "react-redux";
import { getApiError } from "@/shared/api/apiError";
import { requestOutsideCache } from "@/shared/api/baseApi";
import { useI18n } from "@/shared/i18n/useI18n";
import { useNotify } from "@/shared/lib/notifications";
import { Button } from "@/shared/ui/button";
import { Dialog } from "@/shared/ui/dialog";
import { listFieldClass } from "@/shared/ui/server-list";
import { useAdminAccess } from "../access";

type Change = {
    title: string;
    target: string;
    impact: ReactNode;
    url: string;
    method: "PATCH" | "POST" | "PUT" | "DELETE";
    body?: unknown;
    retry?: boolean;
};
export function useBillingAction(refresh: () => void) {
    const { t } = useI18n();
    const { deny } = useAdminAccess();
    const store = useStore();
    const notify = useNotify();
    const [change, review] = useState<Change>();
    const [busy, setBusy] = useState(false);
    const pending = useRef<AbortController | null>(null);
    useEffect(() => () => pending.current?.abort(), []);
    async function confirm(action: Change, reason: string) {
        if (pending.current || !reason) return;
        const controller = new AbortController();
        pending.current = controller;
        setBusy(true);
        review(undefined);
        try {
            await requestOutsideCache(
                {
                    url: action.url + "?reason=" + encodeURIComponent(reason),
                    method: action.method,
                    body: action.body,
                },
                store,
                controller,
            );
            if (controller.signal.aborted) return;
            notify({
                tone: "success",
                message: t(action.retry ? "billing.accepted" : "billing.saved"),
            });
            refresh();
        } catch (error) {
            const { status, code, message } = getApiError(error, t);
            if (controller.signal.aborted || code === "MFA_CANCELLED") return;
            if (status === 403) return deny(error);
            const uncertain = typeof status !== "number" || status >= 500;
            notify({ tone: "error", message: uncertain ? t("billing.uncertain") : message });
            if (uncertain || status === 409) refresh();
        } finally {
            pending.current = null;
            setBusy(false);
        }
    }
    const dialog = busy ? (
        <p role="status">{t("common.wait")}</p>
    ) : (
        change && (
            <Dialog
                alert
                title={change.title}
                description={change.target}
                onClose={() => review(undefined)}
            >
                <div className="my-4 space-y-2 rounded-lg bg-muted p-3 text-sm wrap-anywhere">
                    {change.impact}
                </div>
                <form
                    onSubmit={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        void confirm(
                            change,
                            String(new FormData(event.currentTarget).get("reason") ?? ""),
                        );
                    }}
                >
                    <label className="grid gap-2 text-sm">
                        {t("team.reason")}
                        <select className={listFieldClass} name="reason" required defaultValue="">
                            <option disabled value="">
                                {t("admin.selectReason")}
                            </option>
                            <option value="CUSTOMER_REQUEST">
                                {t("admin.reason.CUSTOMER_REQUEST")}
                            </option>
                            <option value="BILLING_CORRECTION">
                                {t("admin.reason.BILLING_CORRECTION")}
                            </option>
                            {!change.retry && (
                                <option value="CATALOG_UPDATE">
                                    {t("admin.reason.CATALOG_UPDATE")}
                                </option>
                            )}
                        </select>
                    </label>
                    <div className="mt-5 flex flex-wrap justify-end gap-2">
                        <Button variant="secondary" onClick={() => review(undefined)}>
                            {t("mfa.cancel")}
                        </Button>
                        <Button type="submit">{change.title}</Button>
                    </div>
                </form>
            </Dialog>
        )
    );
    return { review, busy, dialog };
}

export const panel = "space-y-4 rounded-xl border border-border bg-card p-5 text-sm wrap-anywhere";
