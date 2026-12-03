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
        <section className="max-w-3xl overflow-hidden rounded-2xl border bg-card shadow-sm">
            <div className="border-b bg-linear-to-br from-brand-leaf/10 via-card to-card px-6 py-7 sm:px-8 sm:py-9">
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <span className="grid size-12 place-items-center rounded-xl border border-brand-leaf/20 bg-card text-brand-leaf">
                        <ReceiptText aria-hidden="true" size={23} strokeWidth={1.7} />
                    </span>
                    <span
                        role="status"
                        className={cn(
                            "rounded-full px-3 py-1 text-xs font-semibold",
                            endsThisPeriod
                                ? "bg-secondary text-secondary-foreground"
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
                <p className="mt-6 text-sm font-medium text-muted-foreground">
                    {t("subscriptions.currentPlan")}
                </p>
                <h2
                    ref={planTitle}
                    tabIndex={-1}
                    className="mt-1 wrap-anywhere font-display text-4xl font-extrabold tracking-[-.055em] outline-none"
                >
                    {subscription.name}
                </h2>
            </div>
            {periodEndLabel && (endsThisPeriod || hasRenewal) && (
                <dl className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 px-6 py-5 sm:px-8">
                    <dt className="flex items-center gap-2.5 text-sm font-medium text-muted-foreground">
                        <CalendarDays aria-hidden="true" size={17} className="text-brand-leaf" />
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
            )}
            {subscription.canCancel && !endsThisPeriod && (
                <div className="flex justify-start border-t px-6 py-4 sm:px-8">
                    <Button
                        variant="secondary"
                        aria-haspopup="dialog"
                        className="border-danger-line text-danger hover:bg-danger-bg"
                        disabled={refreshing}
                        onClick={() => setConfirming(true)}
                    >
                        {t("subscriptions.cancel")}
                    </Button>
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
