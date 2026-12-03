import { Building2 } from "lucide-react";
import { useEffect } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { accountName, useAccountQuery } from "@/features/accounts";
import { CurrentSubscription } from "@/features/subscriptions/CurrentSubscription";
import { PlanCatalog } from "@/features/subscriptions/PlanCatalog";
import { useAccountSubscriptionPlanQuery } from "@/features/subscriptions/subscriptionsApi";
import { getApiError } from "@/shared/api/apiError";
import { useI18n } from "@/shared/i18n/useI18n";
import { Button } from "@/shared/ui/button";

export default function SubscriptionPlansPage() {
    const { accountId = "" } = useParams();
    const [search] = useSearchParams();
    const { t } = useI18n();
    const { currentData: account } = useAccountQuery(accountId);
    const subscription = useAccountSubscriptionPlanQuery(accountId, {
        refetchOnMountOrArgChange: true,
    });

    const currentPlan = subscription.error ? undefined : subscription.currentData;
    const subscriptionError = subscription.error && getApiError(subscription.error, t);
    const noSubscription = subscriptionError?.code === "SUBSCRIPTION_NOT_FOUND";
    const showCatalog = !!currentPlan || noSubscription;
    const paidSubscription = currentPlan?.code === "free" ? undefined : currentPlan;
    const name = account && (accountName(account) || t("accounts.untitled"));
    const checkout = search.get("checkout");
    const awaitingCheckout = checkout === "success" && !paidSubscription;
    const refreshSubscription = subscription.refetch;

    useEffect(() => {
        if (!awaitingCheckout) return;
        const poll = window.setInterval(() => void refreshSubscription(), 3000);
        const stop = window.setTimeout(() => window.clearInterval(poll), 30000);
        return () => {
            window.clearInterval(poll);
            window.clearTimeout(stop);
        };
    }, [awaitingCheckout, refreshSubscription]);

    return (
        <section className="space-y-7 sm:space-y-9">
            <header className="space-y-3">
                {name && (
                    <p className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                        <Building2
                            size={16}
                            aria-hidden="true"
                            className="shrink-0 text-brand-leaf"
                        />
                        <span className="wrap-anywhere">{name}</span>
                    </p>
                )}
                <h1 className="font-display text-[2rem] leading-tight font-extrabold tracking-[-.045em] sm:text-[2.75rem]">
                    {t(paidSubscription ? "accounts.subscription" : "subscriptions.title")}
                </h1>
            </header>

            {(checkout === "canceled" || awaitingCheckout) && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4">
                    <p role="status" className="text-sm text-muted-foreground">
                        {t(
                            awaitingCheckout
                                ? "subscriptions.checkoutPending"
                                : "subscriptions.checkoutCanceled",
                        )}
                    </p>
                    {awaitingCheckout && (
                        <Button
                            size="small"
                            variant="secondary"
                            disabled={subscription.isFetching}
                            onClick={() => void refreshSubscription()}
                        >
                            {t("subscriptions.refreshStatus")}
                        </Button>
                    )}
                </div>
            )}

            {paidSubscription && (
                <CurrentSubscription
                    key={paidSubscription.subscriptionId}
                    accountId={accountId}
                    subscription={paidSubscription}
                    refreshing={subscription.isFetching}
                />
            )}

            {showCatalog ? (
                <PlanCatalog accountId={accountId} currentSubscription={paidSubscription} />
            ) : subscriptionError ? (
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-card p-5">
                    <p role="alert" className="text-sm text-danger">
                        {t("subscriptions.currentError")}
                    </p>
                    <Button
                        size="small"
                        variant="secondary"
                        onClick={() => void subscription.refetch()}
                    >
                        {t("accounts.retry")}
                    </Button>
                </div>
            ) : (
                <p role="status" className="text-sm text-muted-foreground">
                    {t("subscriptions.loadingCurrent")}
                </p>
            )}
        </section>
    );
}
