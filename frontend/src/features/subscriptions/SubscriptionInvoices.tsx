import { useEffect } from "react";
import { Download, ExternalLink } from "lucide-react";
import { useRecordFormat, emptyValue } from "@/features/records/recordFormat";
import { useServerList, type ListColumn } from "@/shared/lib/useServerList";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { ServerList, listFieldClass } from "@/shared/ui/server-list";
import { PayInvoiceButton } from "./PayInvoiceButton";
import {
    useAccountInvoicesQuery,
    type AccountSubscriptionPlan,
    type SubscriptionInvoice,
} from "./subscriptionsApi";

function documentLink(value: string | null) {
    if (!value || !URL.canParse(value)) return;
    const url = new URL(value);
    if (url.protocol === "https:" && url.hostname.endsWith(".stripe.com")) return url.href;
}

export function SubscriptionInvoices({
    accountId,
    subscription,
    refreshing,
    refreshSubscription,
}: {
    accountId: string;
    subscription?: AccountSubscriptionPlan;
    refreshing: boolean;
    refreshSubscription: () => void;
}) {
    const { t, calendarDate, amount } = useRecordFormat();
    const statuses = [
        { value: "OPEN", label: t("invoices.open") },
        { value: "PAID", label: t("invoices.paid") },
    ];
    const filters = [
        { name: "status", label: t("invoices.status"), options: statuses },
        { name: "from", label: t("invoices.from") },
        { name: "to", label: t("invoices.to") },
    ];
    function money(value: number | null, currency: string) {
        return value == null ? emptyValue : amount({ amount: value, currency });
    }
    const columns: ListColumn<SubscriptionInvoice>[] = [
        {
            id: "number",
            label: t("invoices.number"),
            render: (row) => (
                <span className="font-semibold wrap-anywhere">
                    {row.invoiceNumber || emptyValue}
                </span>
            ),
        },
        {
            id: "date",
            label: t("invoices.date"),
            render: (row) => {
                const day = row.createdAt.slice(0, 10);
                return (
                    <time dateTime={day} className="whitespace-nowrap">
                        {calendarDate(day)}
                    </time>
                );
            },
        },
        {
            id: "status",
            label: t("invoices.status"),
            render: (row) => (
                <span
                    className={cn(
                        "inline-flex rounded-full px-2.5 py-1 text-xs font-semibold",
                        row.status === "PAID"
                            ? "bg-brand-leaf/12 text-brand-leaf"
                            : "bg-amber-500/15 text-amber-800 dark:text-amber-300",
                    )}
                >
                    {t(row.status === "PAID" ? "invoices.paid" : "invoices.open")}
                </span>
            ),
        },
        {
            id: "paid",
            label: t("invoices.amountPaid"),
            render: (row) => (
                <div className="whitespace-nowrap tabular-nums">
                    <span aria-hidden="true" className="hidden @max-3xl/list:inline">
                        {t("invoices.amountPaid")}{" "}
                    </span>
                    <span className="font-semibold text-foreground">
                        {money(row.amountPaid, row.currency)}
                    </span>
                    {row.amountDue != null && row.amountDue !== row.amountPaid && (
                        <div className="text-xs text-muted-foreground">
                            {t("invoices.amountDue")} {money(row.amountDue, row.currency)}
                        </div>
                    )}
                </div>
            ),
        },
        {
            id: "remaining",
            label: t("invoices.remaining"),
            render: (row) => (
                <span className="whitespace-nowrap tabular-nums">
                    <span aria-hidden="true" className="hidden @max-3xl/list:inline">
                        {t("invoices.remaining")}{" "}
                    </span>
                    {money(row.amountRemaining, row.currency)}
                </span>
            ),
        },
        {
            id: "actions",
            label: t("invoices.actions"),
            render: (row) => {
                const view = documentLink(row.hostedInvoiceUrl);
                const pdf = documentLink(row.invoicePdf);
                const payable =
                    row.status === "OPEN" &&
                    subscription?.payableInvoiceId === row.id &&
                    subscription.subscriptionId === row.subscriptionId;
                return (
                    <div className="flex flex-wrap items-center justify-end gap-1 @max-3xl/list:max-w-44">
                        {view && (
                            <Button
                                href={view}
                                target="_blank"
                                rel="noopener noreferrer"
                                size="small"
                                variant="secondary"
                                className="px-2"
                            >
                                <ExternalLink size={14} aria-hidden="true" />
                                {t("invoices.view")}
                            </Button>
                        )}
                        {pdf && (
                            <Button
                                href={pdf}
                                target="_blank"
                                rel="noopener noreferrer"
                                download
                                size="small"
                                variant="secondary"
                                className="px-2"
                            >
                                <Download size={14} aria-hidden="true" />
                                {t("invoices.pdf")}
                            </Button>
                        )}
                        {payable && (
                            <PayInvoiceButton
                                accountId={accountId}
                                invoiceId={row.id}
                                amountRemaining={
                                    row.amountRemaining == null
                                        ? undefined
                                        : money(row.amountRemaining, row.currency)
                                }
                                refreshing={refreshing || result.isFetching}
                                refresh={() => {
                                    refreshSubscription();
                                    void result.refetch();
                                }}
                            />
                        )}
                        {!view && !pdf && !payable && emptyValue}
                    </div>
                );
            },
        },
    ];
    const state = useServerList({
        columns,
        filters,
        defaultSort: { sortBy: "createdAt", sortDirection: "desc" },
    });
    const { query, change } = state;
    const status = String(query.status ?? "");
    const from = String(query.from ?? "");
    const to = String(query.to ?? "");
    const invalid = !!from && !!to && from > to;
    const result = useAccountInvoicesQuery(
        {
            accountId,
            page: query.page,
            pageSize: query.pageSize,
            status: status || undefined,
            from: from || undefined,
            to: to || undefined,
        },
        { skip: invalid, refetchOnMountOrArgChange: true },
    );
    const refetch = result.refetch;
    useEffect(() => {
        if (invalid) return;
        // A hosted invoice can be paid in the Stripe tab.
        function refreshOnReturn() {
            void refetch();
            refreshSubscription();
        }
        window.addEventListener("focus", refreshOnReturn);
        return () => window.removeEventListener("focus", refreshOnReturn);
    }, [invalid, refetch, refreshSubscription]);

    const toolbar = (
        <div className="grid grid-cols-2 items-end gap-3 sm:flex sm:flex-wrap">
            <label className="col-span-2 grid gap-1 text-xs font-medium">
                {t("invoices.status")}
                <select
                    className={listFieldClass}
                    value={status}
                    onChange={(event) => change({ status: event.target.value || undefined })}
                >
                    <option value="">{t("list.all")}</option>
                    {statuses.map((option) => (
                        <option key={option.value} value={option.value}>
                            {option.label}
                        </option>
                    ))}
                </select>
            </label>
            {(["from", "to"] as const).map((name) => (
                <label key={name} className="grid min-w-0 gap-1 text-xs font-medium">
                    {t(name === "from" ? "invoices.from" : "invoices.to")}
                    <input
                        className={cn(listFieldClass, "min-w-0")}
                        type="date"
                        value={name === "from" ? from : to}
                        aria-invalid={invalid}
                        onChange={(event) => change({ [name]: event.target.value || undefined })}
                    />
                </label>
            ))}
            {(status || from || to) && (
                <Button
                    size="small"
                    variant="secondary"
                    className="col-span-2"
                    onClick={() => change({ status: undefined, from: undefined, to: undefined })}
                >
                    {t("list.clear")}
                </Button>
            )}
        </div>
    );
    if (invalid)
        return (
            <div className="space-y-3">
                {toolbar}
                <p className="text-sm text-danger" role="alert">
                    {t("invoices.invalidDates")}
                </p>
            </div>
        );
    return (
        <ServerList
            label={t("invoices.title")}
            empty={t("invoices.empty")}
            columns={columns}
            filters={filters}
            state={state}
            result={result}
            toolbar={toolbar}
            stackedOrder={["number", "status", "date", "paid", "remaining", "actions"]}
        />
    );
}
