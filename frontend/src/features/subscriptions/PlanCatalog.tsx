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

export function PlanCatalog({ accountId }: { accountId: string }) {
    const { t, locale } = useI18n();
    const [contactOpen, setContactOpen] = useState(false);
    const catalog = useSubscriptionPlansQuery(undefined, { refetchOnMountOrArgChange: true });
    const [startCheckout, checkout] = useStartSubscriptionCheckoutMutation();
    const checkoutUrl =
        typeof checkout.data === "string" && URL.canParse(checkout.data)
            ? new URL(checkout.data)
            : null;
    const redirectUrl = checkoutUrl?.protocol === "https:" ? checkoutUrl.href : null;

    useEffect(() => {
        if (redirectUrl) window.location.assign(redirectUrl);
    }, [redirectUrl]);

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
        <>
            {checkout.error && (
                <p
                    role="alert"
                    className="rounded-xl border border-danger-line bg-danger-bg p-4 text-sm text-danger"
                >
                    {getApiError(checkout.error, t).message}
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
                                        <h2 className="wrap-anywhere font-display text-2xl font-extrabold tracking-tight">
                                            {plan.name}
                                        </h2>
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
                    const available = !!plan.defaultPrice && plan.defaultPrice.active !== false;
                    const openingCheckout =
                        checkout.isLoading && checkout.originalArgs?.planId === plan.id;
                    const PlanIcon = free ? Sprout : Layers3;
                    return (
                        <li
                            key={plan.id}
                            className={cn(
                                "flex min-w-0 flex-[1_1_16rem] flex-col overflow-hidden rounded-2xl border bg-card shadow-sm",
                                free && "border-brand-leaf/50",
                            )}
                        >
                            <div
                                className={cn(
                                    "flex-1 p-6",
                                    free && "bg-linear-to-br from-brand-leaf/10 to-card",
                                )}
                            >
                                <span
                                    className={cn(
                                        "grid size-11 shrink-0 place-items-center rounded-xl border",
                                        free
                                            ? "border-brand-leaf/20 bg-card text-brand-leaf"
                                            : "bg-secondary text-muted-foreground",
                                    )}
                                >
                                    <PlanIcon aria-hidden="true" size={22} strokeWidth={1.7} />
                                </span>
                                <h2 className="mt-5 wrap-anywhere font-display text-xl font-bold tracking-tight">
                                    {plan.name}
                                </h2>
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
                                        free && "bg-accent text-brand-leaf disabled:opacity-100",
                                    )}
                                    variant={free ? "secondary" : "primary"}
                                    disabled={free || !available || checkout.isLoading}
                                    aria-busy={openingCheckout}
                                    onClick={() =>
                                        void startCheckout({ accountId, planId: plan.id })
                                    }
                                >
                                    {free && <CircleCheck aria-hidden="true" size={16} />}
                                    {t(
                                        free
                                            ? "subscriptions.currentPlan"
                                            : !available
                                              ? "subscriptions.planUnavailable"
                                              : openingCheckout
                                                ? "subscriptions.openingCheckout"
                                                : "subscriptions.choosePlan",
                                        { plan: plan.name },
                                    )}
                                    {!free && available && !openingCheckout && (
                                        <ArrowUpRight aria-hidden="true" size={16} />
                                    )}
                                </Button>
                            </div>
                        </li>
                    );
                })}
            </ul>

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
        </>
    );
}
