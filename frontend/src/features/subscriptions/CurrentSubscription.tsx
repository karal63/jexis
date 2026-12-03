import { CalendarDays, ReceiptText } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { getApiError } from "@/shared/api/apiError";
import { useI18n } from "@/shared/i18n/useI18n";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Dialog } from "@/shared/ui/dialog";
import { useCancelSubscriptionMutation, type AccountSubscriptionPlan } from "./subscriptionsApi";

export function CurrentSubscription({
    accountId,
    subscription,
    refreshing,
}: {
    accountId: string;
    subscription: AccountSubscriptionPlan;
    refreshing: boolean;
}) {
    const { t, locale } = useI18n();
    const [confirming, setConfirming] = useState(false);
    const [cancelSubscription, { isLoading, isSuccess, error, reset }] =
        useCancelSubscriptionMutation();
    const planTitle = useRef<HTMLHeadingElement>(null);
    const endsThisPeriod = subscription.cancelAtPeriodEnd || isSuccess;
    const paymentNeedsAttention =
        subscription.status === "INCOMPLETE" ||
        subscription.status === "PAST_DUE" ||
        subscription.status === "UNPAID";
    const hasRenewal =
        subscription.canCancel &&
        (subscription.status === "ACTIVE" || subscription.status === "TRIALING");
    const periodEnd = subscription.currentPeriodEnd
        ? new Date(subscription.currentPeriodEnd)
        : null;
    const periodEndLabel =
        periodEnd && !Number.isNaN(periodEnd.getTime())
            ? new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(periodEnd)
            : null;
    const showBillingDate = periodEndLabel && (endsThisPeriod || hasRenewal);
    const canCancel = subscription.canCancel && !endsThisPeriod;

    useEffect(() => {
        if (isSuccess && !confirming) planTitle.current?.focus();
    }, [isSuccess, confirming]);

    function dismiss() {
        if (isLoading) return;
        reset();
        setConfirming(false);
    }

    async function confirmCancellation() {
        if (isLoading) return;
        try {
            await cancelSubscription({
                accountId,
                subscriptionId: subscription.subscriptionId,
            }).unwrap();
            setConfirming(false);
        } catch {
            // The dialog keeps the error visible and allows a retry.
        }
    }

    return (
        <section
            aria-label={t("subscriptions.currentPlan")}
            className="flex w-full flex-wrap items-center justify-between gap-x-6 gap-y-4 rounded-xl border bg-card px-4 py-4 shadow-sm sm:px-6"
        >
            <div className="flex min-w-0 items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-brand-leaf/20 bg-card text-brand-leaf">
                    <ReceiptText aria-hidden="true" size={20} strokeWidth={1.7} />
                </span>
                <div className="min-w-0">
                    <p className="text-xs font-medium text-muted-foreground">
                        {t("subscriptions.currentPlan")}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <h2
                            ref={planTitle}
                            tabIndex={-1}
                            className="wrap-anywhere font-display text-xl leading-tight font-bold tracking-tight outline-none"
                        >
                            {subscription.name}
                        </h2>
                        <span
                            role="status"
                            className={cn(
                                "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                                endsThisPeriod
                                    ? "bg-secondary text-secondary-foreground"
                                    : paymentNeedsAttention
                                      ? "bg-danger-bg text-danger"
                                      : "bg-brand-leaf/12 text-brand-leaf",
                            )}
                        >
                            {t(
                                endsThisPeriod
                                    ? "subscriptions.cancellationScheduled"
                                    : `subscriptions.status.${subscription.status}`,
                            )}
                        </span>
                    </div>
                </div>
            </div>
            {(showBillingDate || canCancel) && (
                <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                    {showBillingDate && (
                        <div className="flex items-center gap-2.5">
                            <CalendarDays
                                aria-hidden="true"
                                size={17}
                                className="shrink-0 text-brand-leaf"
                            />
                            <dl>
                                <dt className="text-xs font-medium text-muted-foreground">
                                    {t(
                                        endsThisPeriod
                                            ? "subscriptions.endsOn"
                                            : "subscriptions.nextBillingDate",
                                    )}
                                </dt>
                                <dd className="text-sm font-semibold">
                                    <time dateTime={subscription.currentPeriodEnd ?? undefined}>
                                        {periodEndLabel}
                                    </time>
                                </dd>
                            </dl>
                        </div>
                    )}
                    {canCancel && (
                        <Button
                            size="small"
                            variant="secondary"
                            aria-haspopup="dialog"
                            className="border-danger-line text-danger hover:bg-danger-bg"
                            disabled={refreshing}
                            onClick={() => setConfirming(true)}
                        >
                            {t("subscriptions.cancel")}
                        </Button>
                    )}
                </div>
            )}
            {confirming && (
                <Dialog
                    title={t("subscriptions.cancelTitle")}
                    description={t("subscriptions.cancelDescription")}
                    onClose={dismiss}
                    alert
                >
                    {error && (
                        <p role="alert" className="mt-4 text-sm text-danger">
                            {getApiError(error, t).message}
                        </p>
                    )}
                    <div className="mt-6 flex flex-wrap justify-end gap-3">
                        <Button variant="secondary" onClick={dismiss} disabled={isLoading}>
                            {t("subscriptions.keep")}
                        </Button>
                        <Button
                            className="bg-destructive text-card hover:bg-destructive/85"
                            onClick={() => void confirmCancellation()}
                            disabled={isLoading}
                            aria-busy={isLoading}
                        >
                            {t(
                                isLoading
                                    ? "subscriptions.canceling"
                                    : "subscriptions.confirmCancel",
                            )}
                        </Button>
                    </div>
                </Dialog>
            )}
        </section>
    );
}
