import { Link } from "react-router-dom";
import { useRecordFormat } from "@/features/records/recordFormat";
import type { TranslationKey } from "@/shared/i18n/en";
import { AdminTable } from "./AdminTable";
import { linkStyle, secondaryStyle } from "./companyInfo";
import { UserLink } from "./company";

type Subscription = {
    id: string;
    stripeSubscriptionId: string | null;
    billingUserId: string;
    plan: string;
    status:
        | "INCOMPLETE"
        | "INCOMPLETE_EXPIRED"
        | "TRIALING"
        | "ACTIVE"
        | "PAST_DUE"
        | "CANCELED"
        | "UNPAID"
        | "PAUSED";
    eligible: boolean;
    periodStart: string;
    periodEnd: string | null;
    cancelAtPeriodEnd: boolean;
    canceledAt: string | null;
    scheduledPlan: string | null;
    amount: number;
    currency: string;
    interval: "day" | "week" | "month" | "year";
    intervalCount: number;
};

type Invoice = {
    id: string;
    subscriptionId: string;
    number: string | null;
    createdAt: string;
    due: number | null;
    paid: number;
    remaining: number | null;
    currency: string;
    status: "OPEN" | "PAID";
};

type Event = {
    id: string;
    createdAt: string;
    actorType: "USER" | "STRIPE" | "SYSTEM";
    actorId: string | null;
    action: string;
    resourceType: string;
    resourceId: string;
};

const newest = { sortBy: "createdAt", sortDirection: "desc" } as const;

export function Subscriptions({ id }: { id: string }) {
    const { t, date, amount } = useRecordFormat();
    return (
        <AdminTable<Subscription>
            local
            endpoint={`/admin/accounts/${id}/subscriptions`}
            label={t("admin.subscriptions")}
            empty={t("admin.noSubscriptions")}
            defaultSort={{ sortBy: "currentPeriodStart", sortDirection: "desc" }}
            stackedOrder={["plan", "status", "period", "price", "billing"]}
            columns={[
                {
                    id: "plan",
                    label: t("audit.plan"),
                    render: (s) => (
                        <>
                            <Link className={linkStyle} to={"/admin/subscriptions/" + s.id}>
                                {s.plan}
                            </Link>
                            <span className={secondaryStyle}>{s.id}</span>
                            {s.stripeSubscriptionId && (
                                <span className={secondaryStyle}>{s.stripeSubscriptionId}</span>
                            )}
                        </>
                    ),
                },
                {
                    id: "status",
                    label: t("admin.status"),
                    render: (s) => (
                        <>
                            {t(`subscriptions.status.${s.status}`)}
                            <span className={secondaryStyle}>
                                {t(s.eligible ? "admin.eligible" : "admin.ineligible")}
                            </span>
                            {s.cancelAtPeriodEnd && (
                                <span className={secondaryStyle}>
                                    {t("subscriptions.cancellationScheduled")}
                                </span>
                            )}
                            {s.canceledAt && (
                                <span className={secondaryStyle}>{date(s.canceledAt + "Z")}</span>
                            )}
                            {s.scheduledPlan && (
                                <span className={secondaryStyle}>
                                    {t("admin.scheduled", { plan: s.scheduledPlan })}
                                </span>
                            )}
                        </>
                    ),
                },
                {
                    id: "period",
                    label: t("admin.period"),
                    render: (s) => (
                        <>
                            {date(s.periodStart + "Z")}
                            <span className={secondaryStyle}>
                                {s.periodEnd ? date(s.periodEnd + "Z") : t("admin.noEnd")}
                            </span>
                        </>
                    ),
                },
                {
                    id: "price",
                    label: t("audit.amount"),
                    render: (s) => (
                        <>
                            {amount(s)}
                            <span className={secondaryStyle}>
                                {s.intervalCount} × {t(`admin.${s.interval}`)}
                            </span>
                        </>
                    ),
                },
                {
                    id: "billing",
                    label: t("admin.billingUser"),
                    render: (s) => <UserLink id={s.billingUserId} />,
                },
            ]}
        />
    );
}

export function Invoices({ id }: { id: string }) {
    const { t, date, amount } = useRecordFormat();
    return (
        <AdminTable<Invoice>
            local
            endpoint={`/admin/accounts/${id}/invoices`}
            label={t("invoices.title")}
            empty={t("invoices.empty")}
            defaultSort={newest}
            stackedOrder={["number", "status", "created", "paid", "subscription", "remaining"]}
            columns={[
                {
                    id: "number",
                    label: t("invoices.number"),
                    render: (i) => (
                        <>
                            <Link className={linkStyle} to={"/admin/invoices/" + i.id}>
                                {i.number || i.id}
                            </Link>
                            <span className={secondaryStyle}>{i.id}</span>
                        </>
                    ),
                },
                {
                    id: "subscription",
                    label: t("audit.resource.SUBSCRIPTION"),
                    render: (i) => (
                        <span className="text-xs wrap-anywhere">{i.subscriptionId}</span>
                    ),
                },
                {
                    id: "status",
                    label: t("admin.status"),
                    render: (i) => t(i.status === "OPEN" ? "invoices.open" : "invoices.paid"),
                },
                {
                    id: "created",
                    label: t("invoices.date"),
                    render: (i) => date(i.createdAt + "Z"),
                },
                {
                    id: "paid",
                    label: t("invoices.amountPaid"),
                    render: (i) => (
                        <>
                            {amount({ amount: i.paid, currency: i.currency })}
                            {i.due != null && (
                                <span className={secondaryStyle}>
                                    {t("invoices.amountDue")} ·{" "}
                                    {amount({ amount: i.due, currency: i.currency })}
                                </span>
                            )}
                        </>
                    ),
                },
                {
                    id: "remaining",
                    label: t("invoices.remaining"),
                    render: (i) =>
                        i.remaining == null
                            ? "—"
                            : amount({ amount: i.remaining, currency: i.currency }),
                },
            ]}
        />
    );
}

export function Activity({ id }: { id: string }) {
    const { t, date } = useRecordFormat();
    return (
        <AdminTable<Event>
            local
            endpoint={`/admin/accounts/${id}/activity`}
            label={t("admin.activity")}
            empty={t("audit.empty")}
            defaultSort={newest}
            stackedOrder={["action", "when", "resource", "actor"]}
            columns={[
                {
                    id: "action",
                    label: t("audit.action"),
                    render: (e) => (
                        <span className="font-medium">
                            {t(`audit.action.${e.action}` as TranslationKey)}
                        </span>
                    ),
                },
                {
                    id: "actor",
                    label: t("audit.actor"),
                    render: (e) =>
                        e.actorType === "STRIPE" ? (
                            "Stripe"
                        ) : e.actorType === "SYSTEM" ? (
                            t("home.system")
                        ) : e.actorId ? (
                            <UserLink id={e.actorId} />
                        ) : (
                            t("audit.user")
                        ),
                },
                {
                    id: "resource",
                    label: t("audit.resource"),
                    render: (e) => (
                        <>
                            {t(`audit.resource.${e.resourceType}` as TranslationKey)}
                            <span className={secondaryStyle}>{e.resourceId}</span>
                        </>
                    ),
                },
                { id: "when", label: t("audit.when"), render: (e) => date(e.createdAt) },
            ]}
        />
    );
}
