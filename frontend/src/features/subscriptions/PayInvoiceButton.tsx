import { LoaderCircle } from "lucide-react";
import { useEffect, useEffectEvent, useState } from "react";
import { getApiError } from "@/shared/api/apiError";
import { useI18n } from "@/shared/i18n/useI18n";
import { Button } from "@/shared/ui/button";
import { Dialog } from "@/shared/ui/dialog";
import { usePaySubscriptionInvoiceMutation } from "./subscriptionsApi";

export function PayInvoiceButton({
    accountId,
    invoiceId,
    amountRemaining,
    refreshing,
    refresh,
    onSubmitted,
}: {
    accountId: string;
    invoiceId?: string | null;
    amountRemaining?: string;
    refreshing: boolean;
    refresh: () => void;
    onSubmitted?: () => void;
}) {
    const { t } = useI18n();
    const [confirming, setConfirming] = useState<string>();
    // Keep an accepted payment disabled when switching between Overview and Invoices.
    const [pay, payment] = usePaySubscriptionInvoiceMutation({
        fixedCacheKey: invoiceId ? `invoice:${invoiceId}` : undefined,
    });
    const error = payment.error && getApiError(payment.error, t);
    const checking = !invoiceId || payment.isSuccess;
    const pollStatus = useEffectEvent(refresh);

    useEffect(() => {
        if (!checking) return;
        const poll = window.setInterval(() => pollStatus(), 3000);
        const timeout = window.setTimeout(() => window.clearInterval(poll), 30000);
        return () => {
            window.clearInterval(poll);
            window.clearTimeout(timeout);
        };
    }, [checking, invoiceId]);

    async function confirm() {
        if (!confirming || confirming !== invoiceId || checking || refreshing || payment.isLoading)
            return;
        const result = await pay({ accountId, invoiceId: confirming });
        if ("data" in result) {
            setConfirming(undefined);
            onSubmitted?.();
        }
    }

    return (
        <>
            <Button
                size="small"
                aria-haspopup="dialog"
                disabled={checking || refreshing || payment.isLoading}
                onClick={() => {
                    if (!invoiceId) return;
                    payment.reset();
                    setConfirming(invoiceId);
                }}
            >
                {t("subscriptions.pay")}
            </Button>
            {checking && (
                <span className="flex flex-wrap items-center gap-2">
                    <span role="status" className="inline-flex text-muted-foreground">
                        <LoaderCircle
                            aria-hidden="true"
                            className="size-4 motion-safe:animate-spin"
                        />
                        <span className="sr-only">
                            {t(
                                payment.isSuccess
                                    ? "subscriptions.paymentSubmitted"
                                    : "subscriptions.invoicePending",
                            )}
                        </span>
                    </span>
                    <Button
                        size="small"
                        variant="secondary"
                        onClick={refresh}
                        disabled={refreshing}
                    >
                        {t("subscriptions.refreshStatus")}
                    </Button>
                </span>
            )}
            {confirming && (
                <Dialog
                    title={t("subscriptions.payTitle")}
                    description={t("subscriptions.payDescription")}
                    onClose={() => {
                        if (!payment.isLoading) setConfirming(undefined);
                    }}
                    alert
                >
                    {amountRemaining && (
                        <div className="mt-4 flex justify-between gap-3 rounded-md bg-muted px-3 py-2 text-sm">
                            {t("invoices.remaining")}
                            <strong>{amountRemaining}</strong>
                        </div>
                    )}
                    {error && (
                        <p role="alert" className="mt-4 text-sm text-danger">
                            {error.status === 500
                                ? t("subscriptions.paymentFailed")
                                : error.message}
                        </p>
                    )}
                    {confirming !== invoiceId && (
                        <p role="status" className="mt-4 text-sm text-muted-foreground">
                            {t("subscriptions.billingStatusChanged")}
                        </p>
                    )}
                    <div className="mt-6 flex flex-wrap justify-end gap-3">
                        <Button
                            variant="secondary"
                            onClick={() => setConfirming(undefined)}
                            disabled={payment.isLoading}
                        >
                            {t("subscriptions.close")}
                        </Button>
                        <Button
                            onClick={() => void confirm()}
                            disabled={
                                refreshing ||
                                payment.isLoading ||
                                confirming !== invoiceId ||
                                checking
                            }
                            aria-busy={payment.isLoading}
                        >
                            {t(
                                payment.isLoading
                                    ? "subscriptions.paying"
                                    : "subscriptions.confirmPayment",
                            )}
                        </Button>
                    </div>
                </Dialog>
            )}
        </>
    );
}
