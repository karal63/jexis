import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useRecordFormat } from "@/features/records/recordFormat";
import { useI18n } from "@/shared/i18n/useI18n";
import { Button } from "@/shared/ui/button";
import { RecordFields } from "@/shared/ui/record-fields";
import { useAdminAccess, useAdminRead } from "../access";
import { ActionHistory } from "../AdminActions";
import { AdminTable } from "../AdminTable";
import { ReadState, UserLink } from "../company";
import { linkStyle, secondaryStyle } from "../companyInfo";
import { ResourceLimits } from "../CompanyOverview";
import { CompanyReference } from "../finance/Links";
import { Assignments } from "./Assignments";
import { panel, useBillingAction } from "./BillingAction";
import { Schedule } from "./Schedule";

const statuses = [
    "ACTIVE",
    "TRIALING",
    "INCOMPLETE",
    "INCOMPLETE_EXPIRED",
    "PAST_DUE",
    "UNPAID",
    "PAUSED",
    "CANCELED",
] as const;
type Status = (typeof statuses)[number];
type Row = {
    id: string;
    accountId: string;
    company: string;
    deleted: boolean;
    createdAt: string;
    currency: string;
};
export type Rate = {
    plan: string;
    planId: string;
    priceId: string;
    amount: number;
    currency: string;
    cadence: "day" | "week" | "month" | "year";
    intervalCount: number;
};
export type Subscription = Row &
    Rate & {
        status: Status;
        billingUserId: string;
        stripeSubscriptionId: string | null;
        periodStart: string;
        periodEnd: string | null;
        cancelAtPeriodEnd: boolean;
        canceledAt: string | null;
        scheduledPlan: string | null;
        stripeScheduleId: string | null;
        updatedAt: string | null;
    };
type Invoice = Row & {
    subscriptionId: string;
    subscriptionStatus: Status;
    stripeInvoiceId: string;
    invoiceNumber: string | null;
    status: "OPEN" | "PAID";
    due: number | null;
    paid: number;
    remaining: number | null;
    paymentFailedAt: string | null;
    latestOpen: boolean;
};
type Section = "subscriptions" | "invoices";
const newest = { sortBy: "createdAt", sortDirection: "desc" } as const;
const problem = (invoice: Invoice) =>
    invoice.status === "OPEN" &&
    (invoice.paymentFailedAt || ["PAST_DUE", "UNPAID"].includes(invoice.subscriptionStatus));
function Company({ row }: { row: Row }) {
    const { t } = useI18n();
    return (
        <>
            <CompanyReference id={row.accountId} name={row.company} />
            {row.company && <span className={secondaryStyle}>{row.accountId}</span>}
            {row.deleted && <span className={secondaryStyle}>{t("admin.deleted")}</span>}
        </>
    );
}
function useDirectory() {
    const { t, date } = useRecordFormat();
    return {
        dates: [
            { name: "from", label: t("invoices.from"), type: "date" as const },
            { name: "to", label: t("invoices.to"), type: "date" as const },
        ],
        company: {
            id: "company",
            label: t("admin.companies"),
            render: (row: Row) => <Company row={row} />,
        },
        created: {
            id: "created",
            label: t("admin.created"),
            sortBy: "createdAt",
            render: (row: Row) => date(row.createdAt + "Z"),
        },
    };
}
function Invoices({ subscriptionId }: { subscriptionId?: string }) {
    const { t, amount } = useRecordFormat();
    const { dates, company, created } = useDirectory();
    return (
        <AdminTable<Invoice>
            local={!!subscriptionId}
            endpoint="/admin/billing/invoices"
            scope={subscriptionId ? { subscriptionId } : undefined}
            label={t("invoices.title")}
            empty={t("billing.none")}
            defaultSort={newest}
            searchPlaceholder={t("billing.invoiceSearch")}
            filters={[
                {
                    name: "status",
                    label: t("admin.status"),
                    options: [
                        { value: "OPEN", label: t("invoices.open") },
                        { value: "PAID", label: t("invoices.paid") },
                    ],
                },
                ...dates,
            ]}
            stackedOrder={["number", "status", "company", "created", "paid", "remaining"]}
            columns={[
                {
                    id: "number",
                    label: t("invoices.number"),
                    render: (i) => (
                        <>
                            <Link className={linkStyle} to={"/admin/invoices/" + i.id}>
                                {i.invoiceNumber || i.stripeInvoiceId}
                            </Link>
                            <span className={secondaryStyle}>{i.id}</span>
                        </>
                    ),
                },
                company,
                {
                    id: "status",
                    label: t("admin.status"),
                    render: (i) => (
                        <>
                            {t(i.status === "OPEN" ? "invoices.open" : "invoices.paid")}
                            {problem(i) && (
                                <span className="block text-xs text-danger">
                                    {t("finance.issue.CHECK_BILLING")}
                                </span>
                            )}
                        </>
                    ),
                },
                created,
                {
                    id: "paid",
                    label: t("invoices.amountPaid"),
                    render: (i) => amount({ amount: i.paid, currency: i.currency }),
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
function Subscriptions() {
    const { t, amount, date } = useRecordFormat();
    const { dates, company, created } = useDirectory();
    const [params] = useSearchParams();
    const planId = params.get("planId");
    const scope = planId ? { planId } : undefined;
    return (
        <>
            {planId && (
                <div className="flex flex-wrap gap-3 text-sm wrap-anywhere">
                    {t("audit.plan")} · {planId}
                    <Link className={linkStyle} to="/admin/subscriptions">
                        {t("admin.showAll")}
                    </Link>
                </div>
            )}
            <AdminTable<Subscription>
                endpoint="/admin/billing/subscriptions"
                scope={scope}
                label={t("admin.subscriptions")}
                empty={t("billing.none")}
                defaultSort={newest}
                searchPlaceholder={t("billing.subSearch")}
                filters={[
                    {
                        name: "status",
                        label: t("admin.status"),
                        options: statuses.map((value) => ({
                            value,
                            label: t(`subscriptions.status.${value}`),
                        })),
                    },
                    ...dates,
                ]}
                stackedOrder={["plan", "status", "company", "price", "created", "period"]}
                columns={[
                    {
                        id: "plan",
                        label: t("audit.plan"),
                        render: (s) => (
                            <>
                                <Link
                                    className={linkStyle}
                                    to={
                                        "/admin/subscriptions/" +
                                        s.id +
                                        (planId ? "?planId=" + encodeURIComponent(planId) : "")
                                    }
                                >
                                    {s.plan}
                                </Link>
                                <span className={secondaryStyle}>
                                    {s.stripeSubscriptionId || t("billing.local")}
                                </span>
                                <span className={secondaryStyle}>{s.id}</span>
                            </>
                        ),
                    },
                    company,
                    {
                        id: "status",
                        label: t("admin.status"),
                        render: (s) => (
                            <>
                                {t(`subscriptions.status.${s.status}`)}
                                {s.cancelAtPeriodEnd && (
                                    <span className={secondaryStyle}>
                                        {t("subscriptions.cancellationScheduled")}
                                    </span>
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
                        id: "price",
                        label: t("audit.amount"),
                        render: (s) => (
                            <>
                                {amount(s)}
                                <span className={secondaryStyle}>
                                    {s.intervalCount} × {t(`admin.${s.cadence}`)}
                                </span>
                            </>
                        ),
                    },
                    created,
                    {
                        id: "period",
                        label: t("billing.periodEnd"),
                        render: (s) => (s.periodEnd ? date(s.periodEnd + "Z") : t("admin.noEnd")),
                    },
                ]}
            />
        </>
    );
}
function SubscriptionDetails({ sub: s, refresh }: { sub: Subscription; refresh: () => void }) {
    const { can } = useAdminAccess();
    const { t, amount, date } = useRecordFormat();
    const target = [s.company, s.accountId, s.plan, s.id].filter(Boolean).join(" · ");
    const end = s.periodEnd ? date(s.periodEnd + "Z") : t("admin.noEnd");
    const [now] = useState(Date.now);
    const current =
        ["ACTIVE", "TRIALING"].includes(s.status) &&
        Date.parse(s.periodStart + "Z") <= now &&
        (!s.periodEnd || Date.parse(s.periodEnd + "Z") > now);
    return (
        <>
            <RecordFields
                fields={{
                    [t("admin.companies")]: <Company row={s} />,
                    [t("audit.resource.SUBSCRIPTION")]: s.id,
                    [t("admin.status")]: t(`subscriptions.status.${s.status}`),
                    [t("audit.plan")]: can("admin.plans.read") ? (
                        <Link className={linkStyle} to={"/admin/plans/" + s.planId}>
                            {s.plan}
                        </Link>
                    ) : (
                        s.plan
                    ),
                    [t("audit.amount")]:
                        amount(s) + " · " + s.intervalCount + " × " + t(`admin.${s.cadence}`),
                    [t("admin.billingUser")]: <UserLink id={s.billingUserId} />,
                    [t("admin.period")]: date(s.periodStart + "Z") + " – " + end,
                    [t("finance.stripeReference")]: s.stripeSubscriptionId || t("billing.local"),
                    [t("billing.schedule")]: s.stripeScheduleId,
                    [t("subscriptions.cancellationScheduled")]: s.cancelAtPeriodEnd ? end : null,
                    [t("billing.cancelDate")]: s.canceledAt ? date(s.canceledAt + "Z") : null,
                    [t("billing.next")]: s.scheduledPlan ? s.scheduledPlan + " · " + end : null,
                }}
            />
            {!current && <p className="text-sm text-danger">{t("billing.ineligible")}</p>}
            {!s.deleted && can("admin.companies.read") && <ResourceLimits id={s.accountId} />}
            {!s.deleted &&
                current &&
                s.stripeSubscriptionId &&
                s.periodEnd &&
                can("admin.subscriptions.write") && (
                    <Schedule sub={s} target={target} refresh={refresh} />
                )}
            {can("admin.invoices.read") && (
                <section className="space-y-3">
                    <h2 className="font-semibold">{t("invoices.title")}</h2>
                    <Invoices subscriptionId={s.id} />
                </section>
            )}
            {can("admin.entitlements.read") && (
                <Assignments
                    planId={s.planId}
                    subscription={{
                        accountId: s.accountId,
                        id: s.id,
                        editable:
                            !s.deleted && !["CANCELED", "INCOMPLETE_EXPIRED"].includes(s.status),
                    }}
                    target={target}
                    refresh={refresh}
                />
            )}
        </>
    );
}
function InvoiceDetails({ invoice: i, refresh }: { invoice: Invoice; refresh: () => void }) {
    const { t, date, amount } = useRecordFormat();
    const { can } = useAdminAccess();
    const { review, dialog, busy } = useBillingAction(refresh);
    const money = (value: number | null) =>
        value == null ? "—" : amount({ amount: value, currency: i.currency });
    const retry =
        can("admin.invoices.retry") &&
        !i.deleted &&
        i.status === "OPEN" &&
        i.latestOpen &&
        i.remaining != null &&
        i.remaining > 0 &&
        ["INCOMPLETE", "PAST_DUE", "UNPAID"].includes(i.subscriptionStatus);
    return (
        <>
            <RecordFields
                fields={{
                    [t("admin.companies")]: <Company row={i} />,
                    [t("invoices.number")]: i.invoiceNumber || i.id,
                    [t("admin.status")]: t(i.status === "PAID" ? "invoices.paid" : "invoices.open"),
                    [t("invoices.amountDue")]: money(i.due),
                    [t("invoices.amountPaid")]: money(i.paid),
                    [t("invoices.remaining")]: money(i.remaining),
                    [t("admin.created")]: date(i.createdAt + "Z"),
                    [t("finance.stripeReference")]: i.stripeInvoiceId,
                    [t("billing.failed")]: i.paymentFailedAt ? date(i.paymentFailedAt) : null,
                    [t("audit.resource.SUBSCRIPTION")]: can("admin.subscriptions.read") ? (
                        <Link className={linkStyle} to={"/admin/subscriptions/" + i.subscriptionId}>
                            {i.subscriptionId}
                        </Link>
                    ) : (
                        i.subscriptionId
                    ),
                    [t("billing.subscriptionStatus")]: t(
                        `subscriptions.status.${i.subscriptionStatus}`,
                    ),
                }}
            />
            {i.status === "OPEN" && (
                <section className={panel}>
                    <h2 className="text-base font-semibold">
                        {t(problem(i) ? "finance.issue.CHECK_BILLING" : "invoices.open")}
                    </h2>
                    <p>{t(problem(i) ? "finance.step.CHECK_BILLING" : "billing.openHelp")}</p>
                    {retry && (
                        <Button
                            disabled={busy}
                            onClick={() =>
                                review({
                                    title: t("admin.invoices.retry"),
                                    target: [i.company, i.accountId, i.invoiceNumber, i.id]
                                        .filter(Boolean)
                                        .join(" · "),
                                    url: `/admin/accounts/${i.accountId}/invoices/${i.id}/retry`,
                                    method: "POST",
                                    retry: true,
                                    body: {
                                        subscriptionId: i.subscriptionId,
                                        remaining: i.remaining,
                                        currency: i.currency,
                                    },
                                    impact: t("billing.charge", { amount: money(i.remaining) }),
                                })
                            }
                        >
                            {t("admin.invoices.retry")}
                        </Button>
                    )}
                    {dialog}
                </section>
            )}
        </>
    );
}
function Details({ section, id, refresh }: { section: Section; id: string; refresh: () => void }) {
    const { t } = useI18n();
    const { can } = useAdminAccess();
    const result = useAdminRead<{ items: (Subscription | Invoice)[] }>(
        "/admin/billing/" + section + "?recordId=" + encodeURIComponent(id),
    );
    if (!result.currentData) return <ReadState {...result} />;
    const row = result.currentData.items.find((item) => item.id === id);
    if (!row) return <p role="alert">{t("billing.missing")}</p>;
    return (
        <>
            {"planId" in row ? (
                <SubscriptionDetails sub={row} refresh={refresh} />
            ) : (
                <InvoiceDetails invoice={row} refresh={refresh} />
            )}
            {can("admin.actions.read") && <ActionHistory id={id} />}
        </>
    );
}
export function Records({
    section,
    id,
    refresh,
}: {
    section: Section;
    id?: string;
    refresh: () => void;
}) {
    return id ? (
        <Details section={section} id={id} refresh={refresh} />
    ) : section === "subscriptions" ? (
        <Subscriptions />
    ) : (
        <Invoices />
    );
}
