import { ArrowDownLeft, ArrowRight, ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";
import { useRecordFormat } from "@/features/records/recordFormat";
import type { CashFlow, PendingTransferGroup, WalletBalance } from "../api/accountOverviewApi";

const sectionTitle = "font-display text-lg font-semibold tracking-tight";
const rowLink =
    "grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3 rounded-sm py-3 hover:bg-accent/60 focus-visible:outline-ring";

function PendingGroup({
    group,
    direction,
    currency,
    directory,
}: {
    group: PendingTransferGroup;
    direction: "incoming" | "outgoing";
    currency: string;
    directory: string;
}) {
    const { t, amount, calendarDate } = useRecordFormat();
    const incoming = direction === "incoming";
    const transferType = incoming ? "INBOUND_TRANSFER" : "OUTBOUND_TRANSFER";
    const Icon = incoming ? ArrowDownLeft : ArrowUpRight;
    const search = `?status=PROCESSING&type=${transferType}`;

    return (
        <div className="min-w-0 rounded-md border p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <h3 className="inline-flex items-center gap-1.5 text-sm font-medium">
                    <Icon aria-hidden="true" size={16} className="text-muted-foreground" />
                    {t(incoming ? "overview.pendingIncoming" : "overview.pendingOutgoing")}
                </h3>
                <p className="text-lg font-semibold wrap-anywhere tabular-nums">
                    {amount({ amount: group.amount, currency })}
                </p>
            </div>
            {group.items.length > 0 && (
                <ul className="mt-2 divide-y border-t">
                    {group.items.map((row) => (
                        <li key={row.id}>
                            <Link
                                to={`${directory}/${row.id}`}
                                state={{ directorySearch: search }}
                                className={rowLink}
                            >
                                <span className="min-w-0 space-y-0.5">
                                    <span className="block text-sm font-medium wrap-anywhere">
                                        {row.bankName?.trim() ||
                                            t(
                                                incoming
                                                    ? "team.value.inbound_transfer"
                                                    : "team.value.outbound_transfer",
                                            )}
                                        {row.bankAccountLast4 && (
                                            <span className="ms-1.5 whitespace-nowrap text-xs text-muted-foreground">
                                                •••• {row.bankAccountLast4}
                                            </span>
                                        )}
                                    </span>
                                    {row.expectedArrivalDate && (
                                        <span className="block text-xs text-muted-foreground">
                                            {t("overview.arrivesOn", {
                                                date: calendarDate(row.expectedArrivalDate),
                                            })}
                                        </span>
                                    )}
                                </span>
                                <span className="text-sm font-medium tabular-nums">
                                    {amount(row)}
                                </span>
                            </Link>
                        </li>
                    ))}
                </ul>
            )}
            {group.count > group.items.length && (
                <Link
                    to={directory + search}
                    className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-leaf underline-offset-4 hover:underline"
                >
                    {t(incoming ? "overview.viewPendingIncoming" : "overview.viewPendingOutgoing")}
                    <ArrowRight size={16} aria-hidden="true" />
                </Link>
            )}
        </div>
    );
}

export function PendingTransfersSection({
    incoming,
    outgoing,
    currency,
    directory,
    className,
}: {
    incoming: PendingTransferGroup;
    outgoing: PendingTransferGroup;
    currency: string;
    directory: string;
    className: string;
}) {
    const { t } = useRecordFormat();
    if (incoming.count === 0 && outgoing.count === 0) return null;

    return (
        <section aria-labelledby="overview-pending" className={className}>
            <h2 id="overview-pending" className={sectionTitle}>
                {t("overview.pendingTransfers")}
            </h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <PendingGroup
                    group={incoming}
                    direction="incoming"
                    currency={currency}
                    directory={directory}
                />
                <PendingGroup
                    group={outgoing}
                    direction="outgoing"
                    currency={currency}
                    directory={directory}
                />
            </div>
        </section>
    );
}

export function CashFlowSection({
    flow,
    currency,
    className,
}: {
    flow: CashFlow;
    currency: string;
    className: string;
}) {
    const { t, amount } = useRecordFormat();
    const metrics = [
        { label: t("overview.moneyIn"), amount: flow.moneyIn },
        { label: t("overview.moneyOut"), amount: flow.moneyOut },
        { label: t("overview.netMovement"), amount: flow.net, net: true },
    ];

    return (
        <section aria-labelledby="overview-cash-flow" className={className}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <h2 id="overview-cash-flow" className={sectionTitle}>
                    {t("overview.cashFlow")}
                </h2>
                <p className="text-xs text-muted-foreground">{t("overview.purchasePeriod")}</p>
            </div>
            <dl className="mt-3 divide-y">
                {metrics.map((metric) => (
                    <div
                        key={metric.label}
                        className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-3"
                    >
                        <dt
                            className={
                                metric.net
                                    ? "text-sm font-semibold"
                                    : "text-sm text-muted-foreground"
                            }
                        >
                            {metric.label}
                        </dt>
                        <dd className="font-semibold wrap-anywhere tabular-nums">
                            {amount(
                                { amount: metric.amount, currency },
                                metric.net ? { signDisplay: "exceptZero" } : undefined,
                            )}
                        </dd>
                    </div>
                ))}
            </dl>
        </section>
    );
}

export function WalletBalancesSection({
    wallets,
    directory,
    className,
}: {
    wallets: WalletBalance[];
    directory: string;
    className: string;
}) {
    const { t, amount } = useRecordFormat();

    return (
        <section aria-labelledby="overview-wallet-balances" className={className}>
            <h2 id="overview-wallet-balances" className={sectionTitle}>
                {t("overview.walletBalances")}
            </h2>
            <ul className="mt-3 divide-y">
                {wallets.map((wallet) => (
                    <li key={wallet.id}>
                        <Link to={`${directory}/${wallet.id}`} className={rowLink}>
                            <span className="text-sm font-medium wrap-anywhere">{wallet.name}</span>{" "}
                            <span className="flex items-center gap-2 font-semibold tabular-nums">
                                {amount({
                                    amount: wallet.availableBalance,
                                    currency: wallet.currency,
                                })}
                                <ArrowRight
                                    size={16}
                                    aria-hidden="true"
                                    className="shrink-0 text-brand-leaf"
                                />
                            </span>
                        </Link>
                    </li>
                ))}
            </ul>
        </section>
    );
}
