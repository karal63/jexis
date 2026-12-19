import { CalendarDays, CreditCard, ReceiptText } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { paymentMethodLabel } from "@/features/paymentMethods/paymentMethodLabel";
import { getApiError } from "@/shared/api/apiError";
import { useI18n } from "@/shared/i18n/useI18n";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Dialog } from "@/shared/ui/dialog";
import { ChangeSubscriptionPaymentMethodDialog } from "./ChangeSubscriptionPaymentMethodDialog";
import {
    useCancelSubscriptionMutation,
    useSubscriptionPaymentMethodQuery,
    type AccountSubscriptionPlan,
} from "./subscriptionsApi";
import { PayInvoiceButton } from "./PayInvoiceButton";

export function CurrentSubscription({
    accountId,
    subscription,
    refreshing,
    refreshSubscription,
}: {
    accountId: string;
    subscription: AccountSubscriptionPlan;
    refreshing: boolean;
    refreshSubscription: () => void;
}) {
    const { t, locale } = useI18n();
    const [confirming, setConfirming] = useState(false);
    const [changingMethod, setChangingMethod] = useState(false);
    const [methodSaved, setMethodSaved] = useState(false);
    const billingMethod = useSubscriptionPaymentMethodQuery(subscription.subscriptionId, {
        refetchOnMountOrArgChange: true,
    });
    const [cancelSubscription, cancellation] = useCancelSubscriptionMutation();
    const planTitle = useRef<HTMLHeadingElement>(null);
    const endsThisPeriod = subscription.cancelAtPeriodEnd || cancellation.isSuccess;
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
    const canCancel = subscription.canCancel && !endsThisPeriod && !paymentNeedsAttention;
    const actionError = cancellation.error && getApiError(cancellation.error, t);

    useEffect(() => {
        if (cancellation.isSuccess && !confirming) planTitle.current?.focus();
    }, [cancellation.isSuccess, confirming]);

    function dismiss() {
        if (cancellation.isLoading) return;
        cancellation.reset();
        setConfirming(false);
    }

    async function confirmCancellation() {
        if (!canCancel || cancellation.isLoading) return;
        const result = await cancelSubscription({
            accountId,
            subscriptionId: subscription.subscriptionId,
        });
        if ("data" in result) setConfirming(false);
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
                                paymentNeedsAttention
                                    ? "bg-danger-bg text-danger"
                                    : endsThisPeriod
                                      ? "bg-secondary text-secondary-foreground"
                                      : "bg-brand-leaf/12 text-brand-leaf",
                            )}
                        >
                            {t(
                                endsThisPeriod && !paymentNeedsAttention
                                    ? "subscriptions.cancellationScheduled"
                                    : `subscriptions.status.${subscription.status}`,
                            )}
                        </span>
                    </div>
                </div>
            </div>
            {(showBillingDate || canCancel || paymentNeedsAttention) && (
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
                    {paymentNeedsAttention && (
                        <PayInvoiceButton
                            accountId={accountId}
                            invoiceId={subscription.payableInvoiceId}
                            refreshing={refreshing}
                            refresh={refreshSubscription}
                            onSubmitted={() => planTitle.current?.focus()}
                        />
                    )}
                </div>
            )}
            {(billingMethod.currentData || subscription.canChangePaymentMethod) && (
                <div className="flex w-full flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                    <div className="flex items-center gap-2.5">
                        <CreditCard
                            size={18}
                            aria-hidden="true"
                            className="text-muted-foreground"
                        />
                        <div>
                            <p className="text-xs font-medium text-muted-foreground">
                                {t("subscriptions.billingMethod")}
                            </p>
                            <p className="text-sm font-semibold">
                                {billingMethod.currentData
                                    ? paymentMethodLabel(billingMethod.currentData, t)
                                    : t(
                                          billingMethod.isLoading
                                              ? "subscriptions.loadingMethod"
                                              : "subscriptions.billingMethodUnavailable",
                                      )}
                            </p>
                        </div>
                    </div>
                    {subscription.canChangePaymentMethod && (
                        <Button
                            size="small"
                            variant="secondary"
                            onClick={() => {
                                setMethodSaved(false);
                                setChangingMethod(true);
                            }}
                            disabled={billingMethod.isFetching}
                        >
                            {t("subscriptions.changeMethod")}
                        </Button>
                    )}
                    {methodSaved && (
                        <p role="status" className="w-full text-sm">
                            {t("subscriptions.methodSaved")}
                        </p>
                    )}
                </div>
            )}
            {changingMethod && subscription.canChangePaymentMethod && (
                <ChangeSubscriptionPaymentMethodDialog
                    accountId={accountId}
                    subscriptionId={subscription.subscriptionId}
                    currentMethodId={billingMethod.currentData?.id}
                    onClose={() => setChangingMethod(false)}
                    onSaved={() => {
                        setChangingMethod(false);
                        setMethodSaved(true);
                    }}
                />
            )}
            {confirming && (
                <Dialog
                    title={t("subscriptions.cancelTitle")}
                    description={t("subscriptions.cancelDescription")}
                    onClose={dismiss}
                    alert
                >
                    {actionError && (
                        <p role="alert" className="mt-4 text-sm text-danger">
                            {actionError.message}
                        </p>
                    )}
                    {!canCancel && !cancellation.isLoading && !cancellation.isSuccess && (
                        <p role="status" className="mt-4 text-sm text-muted-foreground">
                            {t("subscriptions.billingStatusChanged")}
                        </p>
                    )}
                    <div className="mt-6 flex flex-wrap justify-end gap-3">
                        <Button
                            variant="secondary"
                            onClick={dismiss}
                            disabled={cancellation.isLoading}
                        >
                            {t("subscriptions.keep")}
                        </Button>
                        <Button
                            className="bg-destructive text-card hover:bg-destructive/85"
                            onClick={() => void confirmCancellation()}
                            disabled={cancellation.isLoading || !canCancel}
                            aria-busy={cancellation.isLoading}
                        >
                            {t(
                                cancellation.isLoading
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
