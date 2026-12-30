import { ArrowUpRight, Check, ChevronLeft, ChevronRight, Minus } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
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
    type PlanChange,
    type PlanPrice,
    type PlanLimit,
    type SubscriptionPlan,
} from "./subscriptionsApi";

type BillingInterval = PlanPrice["interval"];
const intervalLabels = {
    month: "subscriptions.monthlyView",
    year: "subscriptions.yearlyView",
    week: "subscriptions.weeklyView",
    day: "subscriptions.dailyView",
} as const;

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

function availablePrices(plan: SubscriptionPlan) {
    const prices = plan.prices ?? (plan.defaultPrice ? [plan.defaultPrice] : []);
    return prices.filter((price) => price.active !== false);
}

function priceChange(
    subscription: AccountSubscriptionPlan | undefined,
    planId: string,
    price: PlanPrice,
) {
    if (!subscription) return "UPGRADE";
    return subscription.priceChanges && price.id
        ? subscription.priceChanges[price.id]
        : subscription.planChanges?.[planId];
}

function catalogForInterval(
    plans: SubscriptionPlan[],
    interval: BillingInterval,
    locale: string,
    subscription?: AccountSubscriptionPlan,
) {
    return plans
        .flatMap((plan) => {
            const free = plan.code === "free";
            const enterprise = plan.code.toLowerCase() === "enterprise";
            const matches = availablePrices(plan).filter((price) => price.interval === interval);
            const checkoutPrices = matches.filter((price) =>
                priceChange(subscription, plan.id, price),
            );
            const options = checkoutPrices.length > 0 ? checkoutPrices : matches;
            const price = free
                ? plan.defaultPrice
                : (subscription?.priceId &&
                      matches.find(({ id }) => id === subscription.priceId)) ||
                  (plan.defaultPrice?.id &&
                      options.find(({ id }) => id === plan.defaultPrice?.id)) ||
                  options.toSorted(
                      (a, b) =>
                          a.intervalCount - b.intervalCount ||
                          (displayPrice(a, locale)?.amount ?? 0) -
                              (displayPrice(b, locale)?.amount ?? 0) ||
                          (a.id ?? "").localeCompare(b.id ?? ""),
                  )[0] ||
                  null;
            if (!free && !enterprise && !price) return [];
            const isCurrent = subscription
                ? Boolean(
                      plan.id === subscription.id &&
                          (!subscription.priceId || price?.id === subscription.priceId),
                  )
                : free;
            return [
                {
                    plan,
                    free,
                    enterprise,
                    price,
                    isCurrent,
                    display: enterprise ? null : displayPrice(price, locale),
                    change:
                        !free && !enterprise && price
                            ? priceChange(subscription, plan.id, price)
                            : undefined,
                },
            ];
        })
        .sort(
            (left, right) =>
                Number(left.enterprise) - Number(right.enterprise) ||
                (left.display?.amount ?? Infinity) - (right.display?.amount ?? Infinity) ||
                left.plan.name.localeCompare(right.plan.name, locale),
        );
}

type Selection = { plan: SubscriptionPlan; price: PlanPrice; change: PlanChange };

function PlanLimits({ limits }: { limits: PlanLimit[] }) {
    const { t, locale } = useI18n();
    const formatter = new Intl.NumberFormat(locale);
    return (
        <ul
            className="row-start-3 space-y-2 border-t p-4 text-sm"
            aria-label={t("subscriptions.limits")}
        >
            {limits.map(({ resource, limit }) => {
                const Icon = limit === "0" ? Minus : Check;
                return (
                    <li key={resource} className="flex items-start gap-2 wrap-anywhere">
                        <Icon
                            aria-hidden="true"
                            size={16}
                            className={cn(
                                "mt-0.5 shrink-0",
                                limit === "0" ? "text-muted-foreground" : "text-brand-leaf",
                            )}
                        />
                        {t(`subscriptions.limit.${resource}`, {
                            count: Number(limit),
                            amount: formatter.format(BigInt(limit)),
                        })}
                    </li>
                );
            })}
        </ul>
    );
}

export function PlanCatalog({
    accountId,
    subscription,
}: {
    accountId: string;
    subscription?: AccountSubscriptionPlan | null;
}) {
    // Free accounts use the new checkout flow, but still have account-specific limits.
    const currentSubscription =
        subscription?.code === "free" ? undefined : (subscription ?? undefined);
    const { t, locale } = useI18n();
    const [selectedInterval, setSelectedInterval] = useState<BillingInterval>();
    const interval = selectedInterval ?? currentSubscription?.priceInterval ?? "month";
    const [contactOpen, setContactOpen] = useState(false);
    const [planToConfirm, setPlanToConfirm] = useState<Selection | null>(null);
    const catalog = useSubscriptionPlansQuery(undefined, { refetchOnMountOrArgChange: true });
    const [startCheckout, checkout] = useStartSubscriptionCheckoutMutation();
    const row = useRef<HTMLDivElement>(null);
    const [edge, setEdge] = useState({ previous: false, next: false });
    const checkoutUrl =
        typeof checkout.data === "string" && URL.canParse(checkout.data)
            ? new URL(checkout.data)
            : null;
    const redirectUrl = checkoutUrl?.protocol === "https:" ? checkoutUrl.href : null;
    const checkoutError = checkout.error && getApiError(checkout.error, t).message;
    const PlanHeading = currentSubscription ? "h3" : "h2";

    const updateScroll = useCallback(() => {
        if (!row.current) return;
        const { scrollLeft, scrollWidth, clientWidth } = row.current;
        setEdge({ previous: scrollLeft > 1, next: scrollWidth - clientWidth - scrollLeft > 1 });
    }, []);

    useEffect(() => {
        const element = row.current;
        if (!element) return;
        element.scrollLeft = 0;
        updateScroll();
        if (typeof ResizeObserver === "undefined") return;
        const observer = new ResizeObserver(updateScroll);
        observer.observe(element);
        if (element.firstElementChild) observer.observe(element.firstElementChild);
        return () => observer.disconnect();
    }, [catalog.currentData, catalog.error, interval, updateScroll]);

    useEffect(() => {
        if (redirectUrl) window.location.assign(redirectUrl);
    }, [redirectUrl]);

    function scrollPlans(direction: number) {
        const element = row.current;
        const card = element?.querySelector("li");
        if (card && element) element.scrollBy({ left: direction * (card.offsetWidth + 12) });
    }

    function choosePlan(plan: SubscriptionPlan, price: PlanPrice, change: PlanChange) {
        if (currentSubscription) {
            checkout.reset();
            setPlanToConfirm({ plan, price, change });
        } else {
            void startCheckout({ accountId, planId: plan.id, priceId: price.id });
        }
    }

    function dismissPlanChange() {
        if (checkout.isLoading) return;
        checkout.reset();
        setPlanToConfirm(null);
    }

    async function confirmPlanChange() {
        if (!planToConfirm || checkout.isLoading) return;
        const { plan, price } = planToConfirm;
        const result = await startCheckout({ accountId, planId: plan.id, priceId: price.id });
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

    const plans = catalogForInterval(catalog.currentData, interval, locale, currentSubscription);
    const configuredIntervals = new Set(
        catalog.currentData.flatMap((plan) => availablePrices(plan).map((price) => price.interval)),
    );
    const intervals = (Object.keys(intervalLabels) as BillingInterval[]).filter(
        (option) =>
            option === "month" ||
            option === "year" ||
            option === interval ||
            configuredIntervals.has(option),
    );
    const confirmPrice = planToConfirm && displayPrice(planToConfirm.price, locale);

    return (
        <section className="min-w-0 space-y-4">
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
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div
                    role="group"
                    aria-label={t("subscriptions.billingInterval")}
                    className="inline-flex flex-wrap gap-1 rounded-lg bg-muted p-1"
                >
                    {intervals.map((option) => (
                        <button
                            key={option}
                            type="button"
                            aria-pressed={option === interval}
                            className={cn(
                                "min-h-9 rounded-md border border-transparent px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring",
                                option === interval
                                    ? "border-border bg-card text-foreground"
                                    : "text-muted-foreground hover:text-foreground",
                            )}
                            onClick={() => setSelectedInterval(option)}
                        >
                            {t(intervalLabels[option])}
                        </button>
                    ))}
                </div>
                <div className="flex gap-2">
                    <Button
                        size="small"
                        variant="secondary"
                        className="size-9 rounded-full px-0"
                        aria-label={t("subscriptions.previousPlans")}
                        disabled={!edge.previous}
                        onClick={() => scrollPlans(-1)}
                    >
                        <ChevronLeft size={17} aria-hidden="true" />
                    </Button>
                    <Button
                        size="small"
                        variant="secondary"
                        className="size-9 rounded-full px-0"
                        aria-label={t("subscriptions.nextPlans")}
                        disabled={!edge.next}
                        onClick={() => scrollPlans(1)}
                    >
                        <ChevronRight size={17} aria-hidden="true" />
                    </Button>
                </div>
            </div>
            {!plans.some(({ free, enterprise }) => !free && !enterprise) && (
                <p role="status" className="text-sm text-muted-foreground">
                    {t("subscriptions.noPricesForInterval")}
                </p>
            )}
            <div
                ref={row}
                role="region"
                aria-label={t("subscriptions.planComparison")}
                tabIndex={0}
                onScroll={updateScroll}
                className="snap-x overflow-x-auto overscroll-x-contain pb-2 [scrollbar-width:thin] focus-visible:outline-2 focus-visible:outline-ring motion-safe:scroll-smooth"
            >
                <ul
                    role="list"
                    aria-label={t("subscriptions.availablePlans")}
                    className="grid w-max min-w-full auto-cols-[13rem] grid-flow-col grid-rows-[auto_auto_1fr] gap-x-3 sm:auto-cols-[14rem]"
                >
                    {plans.map(({ plan, enterprise, price, isCurrent, display, change }) => {
                        const limits =
                            isCurrent && subscription?.id === plan.id
                                ? (subscription.limits ?? plan.limits)
                                : plan.limits;
                        const available = !isCurrent && price && change;
                        const submitting =
                            checkout.isLoading &&
                            checkout.originalArgs?.planId === plan.id &&
                            checkout.originalArgs?.priceId === price?.id;
                        const changingInterval =
                            plan.id === currentSubscription?.id &&
                            price?.interval !== currentSubscription.priceInterval;
                        const downgrade = change === "DOWNGRADE";
                        return (
                            <li
                                key={plan.id}
                                className={cn(
                                    "row-span-3 grid snap-start grid-rows-subgrid overflow-hidden rounded-xl border bg-card",
                                    isCurrent && "border-foreground/30",
                                )}
                            >
                                <div className="flex min-w-0 flex-col p-4">
                                    <PlanHeading className="wrap-anywhere font-display text-base font-semibold">
                                        {plan.name}
                                    </PlanHeading>
                                    <p
                                        className={cn(
                                            "mt-2 wrap-anywhere font-display font-bold tracking-tight",
                                            display ? "text-2xl tabular-nums" : "text-base",
                                        )}
                                    >
                                        {enterprise
                                            ? t("subscriptions.customPrice")
                                            : (display?.label ??
                                              t("subscriptions.priceUnavailable"))}
                                    </p>
                                    {price && !enterprise && display && display.amount > 0 && (
                                        <p className="mt-1 text-xs text-muted-foreground">
                                            {billingPeriod(price, locale, t)}
                                        </p>
                                    )}
                                    <div className="mt-auto pt-4">
                                        {enterprise ? (
                                            <Button
                                                variant="secondary"
                                                className="w-full"
                                                aria-haspopup="dialog"
                                                onClick={() => setContactOpen(true)}
                                            >
                                                {t("subscriptions.contact")}
                                            </Button>
                                        ) : (
                                            <Button
                                                className={cn(
                                                    "w-full px-3",
                                                    available &&
                                                        change === "UPGRADE" &&
                                                        "border-brand-leaf/30 text-brand-leaf hover:bg-brand-leaf/8",
                                                )}
                                                variant="secondary"
                                                disabled={!available || checkout.isLoading}
                                                aria-busy={submitting}
                                                aria-label={
                                                    available && !submitting && !changingInterval
                                                        ? t(
                                                              downgrade
                                                                  ? "subscriptions.downgradePlan"
                                                                  : "subscriptions.upgradePlan",
                                                              { plan: plan.name },
                                                          )
                                                        : undefined
                                                }
                                                aria-haspopup={
                                                    currentSubscription && available
                                                        ? "dialog"
                                                        : undefined
                                                }
                                                onClick={() =>
                                                    price &&
                                                    change &&
                                                    choosePlan(plan, price, change)
                                                }
                                            >
                                                {isCurrent && (
                                                    <Check size={16} aria-hidden="true" />
                                                )}
                                                {t(
                                                    isCurrent
                                                        ? "subscriptions.currentPlan"
                                                        : !available
                                                          ? "subscriptions.planUnavailable"
                                                          : submitting
                                                            ? currentSubscription
                                                                ? "subscriptions.changingPlan"
                                                                : "subscriptions.openingCheckout"
                                                            : changingInterval
                                                              ? "subscriptions.switchInterval"
                                                              : downgrade
                                                                ? "subscriptions.downgrade"
                                                                : "subscriptions.upgrade",
                                                )}
                                            </Button>
                                        )}
                                    </div>
                                </div>
                                {plan.description && (
                                    <p className="border-t bg-muted/40 p-4 wrap-anywhere text-sm leading-5 text-muted-foreground">
                                        {plan.description}
                                    </p>
                                )}
                                {limits && limits.length > 0 && <PlanLimits limits={limits} />}
                            </li>
                        );
                    })}
                </ul>
            </div>

            {planToConfirm && confirmPrice && (
                <Dialog
                    title={t("subscriptions.changePlanTitle", { plan: planToConfirm.plan.name })}
                    description={t(
                        planToConfirm.change === "CHANGE_INTERVAL"
                            ? "subscriptions.intervalChangeDescription"
                            : "subscriptions.changePlanDescription",
                    )}
                    onClose={dismissPlanChange}
                >
                    <p className="mt-3 text-sm font-medium">
                        {confirmPrice.label} · {billingPeriod(planToConfirm.price, locale, t)}
                    </p>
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
