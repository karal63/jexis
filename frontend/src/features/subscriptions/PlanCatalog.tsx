import { ArrowUpRight, Building2, CircleCheck, Layers3, Sprout } from "lucide-react";
import { useEffect, useState } from "react";
import { getApiError } from "@/shared/api/apiError";
import { useI18n } from "@/shared/i18n/useI18n";
import type { Translator } from "@/shared/i18n/en";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Dialog } from "@/shared/ui/dialog";
import {
    useStartSubscriptionCheckoutMutation,
    useSubscriptionPlansQuery,
    type AccountSubscriptionPlan,
    type PlanPrice,
    type SubscriptionPlan,
} from "./subscriptionsApi";

function displayPrice(price: PlanPrice | null, locale: string) {
    if (!price) return null;
    const formatter = new Intl.NumberFormat(locale, {
        style: "currency",
        currency: price.currency,
    });
    const amount =
        price.unitAmount / 10 ** (formatter.resolvedOptions().maximumFractionDigits ?? 2);
    return { amount, label: formatter.format(amount) };
}

function billingPeriod(price: PlanPrice, locale: string, t: Translator) {
    if (price.intervalCount === 1 && price.interval === "month") return t("subscriptions.monthly");
    if (price.intervalCount === 1 && price.interval === "year") return t("subscriptions.annually");
    const period = new Intl.NumberFormat(locale, {
        style: "unit",
        unit: price.interval,
        unitDisplay: "long",
    }).format(price.intervalCount);
    return t("subscriptions.billingPeriod", { period });
}

function sortedCatalog(plans: SubscriptionPlan[], locale: string) {
    return plans
        .map((plan) => {
            const enterprise = plan.code.toLowerCase() === "enterprise";
            return {
                plan,
                enterprise,
                price: enterprise ? null : displayPrice(plan.defaultPrice, locale),
            };
        })
        .sort(
            (left, right) =>
                Number(left.enterprise) - Number(right.enterprise) ||
                (left.price?.amount ?? Infinity) - (right.price?.amount ?? Infinity) ||
                left.plan.name.localeCompare(right.plan.name, locale),
        );
}

export function PlanCatalog({
    accountId,
    currentSubscription,
}: {
    accountId: string;
    currentSubscription?: AccountSubscriptionPlan;
}) {
    const { t, locale } = useI18n();
    const [contactOpen, setContactOpen] = useState(false);
    const [planToConfirm, setPlanToConfirm] = useState<SubscriptionPlan | null>(null);
    const catalog = useSubscriptionPlansQuery(undefined, { refetchOnMountOrArgChange: true });
    const [startCheckout, checkout] = useStartSubscriptionCheckoutMutation();
    const checkoutUrl =
        typeof checkout.data === "string" && URL.canParse(checkout.data)
            ? new URL(checkout.data)
            : null;
    const redirectUrl = checkoutUrl?.protocol === "https:" ? checkoutUrl.href : null;
    const checkoutError = checkout.error && getApiError(checkout.error, t).message;
    const PlanHeading = currentSubscription ? "h3" : "h2";

    useEffect(() => {
        if (redirectUrl) window.location.assign(redirectUrl);
    }, [redirectUrl]);

    function choosePlan(plan: SubscriptionPlan) {
        if (currentSubscription) {
            checkout.reset();
            setPlanToConfirm(plan);
        } else {
            void startCheckout({ accountId, planId: plan.id });
        }
    }

    function dismissPlanChange() {
        if (checkout.isLoading) return;
        checkout.reset();
        setPlanToConfirm(null);
    }

    async function confirmPlanChange() {
        if (!planToConfirm || checkout.isLoading) return;
        const result = await startCheckout({ accountId, planId: planToConfirm.id });
        if ("data" in result) setPlanToConfirm(null);
    }

    if (catalog.error) {
        return (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-card p-5">
                <p role="alert" className="text-sm text-danger">
                    {t("subscriptions.catalogError")}
                </p>
                <Button size="small" variant="secondary" onClick={() => void catalog.refetch()}>
                    {t("accounts.retry")}
                </Button>
            </div>
        );
    }

    if (!catalog.currentData) {
        return (
            <p role="status" className="text-sm text-muted-foreground">
                {t("subscriptions.loadingPlans")}
            </p>
        );
    }

    if (catalog.currentData.length === 0) {
        return (
            <p className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">
                {t("subscriptions.empty")}
            </p>
        );
    }

    return (
        <section className="space-y-4">
            {currentSubscription && (
                <h2 className="font-display text-xl font-bold tracking-tight">
                    {t("subscriptions.availablePlans")}
                </h2>
            )}
            {checkoutError && !planToConfirm && (
                <p
                    role="alert"
                    className="rounded-xl border border-danger-line bg-danger-bg p-4 text-sm text-danger"
                >
                    {checkoutError}
                </p>
            )}
            {checkout.isSuccess && checkout.data === null && (
                <p role="status" className="text-sm text-muted-foreground">
                    {t("subscriptions.changeSubmitted")}
                </p>
            )}
            {checkout.isSuccess && checkout.data !== null && !redirectUrl && (
                <p
                    role="alert"
                    className="rounded-xl border border-danger-line bg-danger-bg p-4 text-sm text-danger"
                >
                    {t("subscriptions.checkoutError")}
                </p>
            )}
            {redirectUrl && (
                <Button href={redirectUrl} variant="secondary">
                    {t("subscriptions.continueCheckout")}
                    <ArrowUpRight aria-hidden="true" size={16} />
                </Button>
            )}
            <ul
                aria-label={t("subscriptions.availablePlans")}
                className="flex flex-wrap gap-4 lg:gap-5"
            >
                {sortedCatalog(catalog.currentData, locale).map(({ plan, enterprise, price }) => {
                    if (enterprise) {
                        return (
                            <li
                                key={plan.id}
                                className="flex basis-full flex-wrap items-center justify-between gap-6 rounded-2xl border border-white/10 bg-linear-to-br from-brand-forest via-brand-forest to-[#294534] p-6 text-white shadow-sm sm:px-8 sm:py-7"
                            >
                                <div className="flex min-w-0 flex-1 basis-64 items-start gap-4">
                                    <span className="hidden size-11 shrink-0 place-items-center rounded-xl border border-white/15 bg-white/10 text-brand-lime sm:grid">
                                        <Building2 aria-hidden="true" size={22} strokeWidth={1.7} />
                                    </span>
                                    <div className="min-w-0 space-y-2">
                                        <PlanHeading className="wrap-anywhere font-display text-2xl font-extrabold tracking-tight">
                                            {plan.name}
                                        </PlanHeading>
                                        <p className="text-sm font-semibold text-brand-lime">
                                            {t("subscriptions.customPrice")}
                                        </p>
                                        {plan.description && (
                                            <p className="wrap-anywhere text-sm leading-6 text-white/75">
                                                {plan.description}
                                            </p>
                                        )}
                                    </div>
                                </div>
                                <Button
                                    variant="inverse"
                                    className="w-full bg-white text-brand-forest hover:bg-[#e9f1e8] focus-visible:ring-offset-brand-forest sm:w-auto"
                                    aria-haspopup="dialog"
                                    onClick={() => setContactOpen(true)}
                                >
                                    {t("subscriptions.contact")}
                                    <ArrowUpRight aria-hidden="true" size={16} />
                                </Button>
                            </li>
                        );
                    }

                    const free = plan.code === "free";
                    const isCurrent = currentSubscription
                        ? plan.id === currentSubscription.id
                        : free;
                    const change = currentSubscription
                        ? currentSubscription.planChanges?.[plan.id]
                        : "UPGRADE";
                    const available =
                        !free &&
                        !!plan.defaultPrice &&
                        plan.defaultPrice.active !== false &&
                        change !== undefined;
                    const openingCheckout =
                        checkout.isLoading && checkout.originalArgs?.planId === plan.id;
                    const PlanIcon = free ? Sprout : Layers3;
                    return (
                        <li
                            key={plan.id}
                            className={cn(
                                "flex min-w-0 flex-[1_1_16rem] flex-col overflow-hidden rounded-2xl border bg-card shadow-sm",
                                isCurrent && "border-brand-leaf/50",
                            )}
                        >
                            <div
                                className={cn(
                                    "flex-1 p-6",
                                    isCurrent && "bg-linear-to-br from-brand-leaf/10 to-card",
                                )}
                            >
                                <span
                                    className={cn(
                                        "grid size-11 shrink-0 place-items-center rounded-xl border",
                                        isCurrent
                                            ? "border-brand-leaf/20 bg-card text-brand-leaf"
                                            : "bg-secondary text-muted-foreground",
                                    )}
                                >
                                    <PlanIcon aria-hidden="true" size={22} strokeWidth={1.7} />
                                </span>
                                <PlanHeading className="mt-5 wrap-anywhere font-display text-xl font-bold tracking-tight">
                                    {plan.name}
                                </PlanHeading>
                                <p
                                    className={cn(
                                        "mt-3 wrap-anywhere font-display font-extrabold",
                                        price
                                            ? "text-4xl tracking-[-.055em] tabular-nums"
                                            : "text-lg",
                                    )}
                                >
                                    {price?.label ?? t("subscriptions.priceUnavailable")}
                                </p>
                                {price && price.amount > 0 && plan.defaultPrice && (
                                    <p className="mt-1 text-sm font-medium text-muted-foreground">
                                        {billingPeriod(plan.defaultPrice, locale, t)}
                                    </p>
                                )}
                            </div>
                            <div className="space-y-4 border-t px-6 py-4">
                                {plan.description && (
                                    <p className="wrap-anywhere text-sm leading-6 text-muted-foreground">
                                        {plan.description}
                                    </p>
                                )}
                                <Button
                                    className={cn(
                                        "w-full",
                                        isCurrent &&
                                            "bg-accent text-brand-leaf disabled:opacity-100",
                                    )}
                                    variant={
                                        !isCurrent && available && change === "UPGRADE"
                                            ? "primary"
                                            : "secondary"
                                    }
                                    disabled={isCurrent || !available || checkout.isLoading}
                                    aria-busy={openingCheckout}
                                    aria-haspopup={
                                        currentSubscription && available && !isCurrent
                                            ? "dialog"
                                            : undefined
                                    }
                                    onClick={() => choosePlan(plan)}
                                >
                                    {isCurrent && <CircleCheck aria-hidden="true" size={16} />}
                                    {t(
                                        isCurrent
                                            ? "subscriptions.currentPlan"
                                            : !available
                                              ? "subscriptions.planUnavailable"
                                              : openingCheckout
                                                ? currentSubscription
                                                    ? "subscriptions.changingPlan"
                                                    : "subscriptions.openingCheckout"
                                                : change === "DOWNGRADE"
                                                  ? "subscriptions.downgradePlan"
                                                  : "subscriptions.upgradePlan",
                                        { plan: plan.name },
                                    )}
                                    {!currentSubscription && available && !openingCheckout && (
                                        <ArrowUpRight aria-hidden="true" size={16} />
                                    )}
                                </Button>
                            </div>
                        </li>
                    );
                })}
            </ul>

            {planToConfirm && (
                <Dialog
                    title={t("subscriptions.changePlanTitle", { plan: planToConfirm.name })}
                    description={t("subscriptions.changePlanDescription")}
                    onClose={dismissPlanChange}
                >
                    {checkoutError && (
                        <p role="alert" className="mt-4 text-sm text-danger">
                            {checkoutError}
                        </p>
                    )}
                    <div className="mt-6 flex flex-wrap justify-end gap-3">
                        <Button
                            variant="secondary"
                            onClick={dismissPlanChange}
                            disabled={checkout.isLoading}
                        >
                            {t("subscriptions.keepPlan")}
                        </Button>
                        <Button
                            onClick={() => void confirmPlanChange()}
                            disabled={checkout.isLoading}
                            aria-busy={checkout.isLoading}
                        >
                            {t(
                                checkout.isLoading
                                    ? "subscriptions.changingPlan"
                                    : "subscriptions.confirmPlanChange",
                            )}
                        </Button>
                    </div>
                </Dialog>
            )}

            {contactOpen && (
                <Dialog
                    title={t("subscriptions.contact")}
                    description={t("subscriptions.contactComingSoon")}
                    onClose={() => setContactOpen(false)}
                >
                    <div className="mt-5 flex justify-end">
                        <Button variant="secondary" onClick={() => setContactOpen(false)}>
                            {t("subscriptions.close")}
                        </Button>
                    </div>
                </Dialog>
            )}
        </section>
    );
}
