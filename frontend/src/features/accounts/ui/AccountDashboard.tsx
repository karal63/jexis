import { AlertTriangle, ArrowRight, CreditCard, Plus, WalletCards } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { MemberCardList } from "@/features/cards/MemberCardList";
import { myCardsDirectory } from "@/features/cards/cardLabels";
import { useMemberOverviewCardsQuery } from "@/features/cards/cardsApi";
import { useRecordFormat } from "@/features/records/recordFormat";
import {
    myTransactionsDirectory,
    transactionsDirectory,
    transactionTitle,
} from "@/features/transactions/transactionLabels";
import { useAccountTransactionsQuery } from "@/features/transactions/transactionsApi";
import { WalletActionDialog } from "@/features/wallets/WalletActionDialog";
import { getApiError } from "@/shared/api/apiError";
import { useI18n } from "@/shared/i18n/useI18n";
import { Button } from "@/shared/ui/button";
import { useAccountOverviewQuery, type TransferIssue } from "../api/accountOverviewApi";
import { MemberActivity } from "./MemberActivity";
import { CardPurchasesChart } from "./CardPurchasesChart";
import {
    CashFlowSection,
    PendingTransfersSection,
    WalletBalancesSection,
} from "./AccountDashboardSections";

const memberPanel = "min-w-0 rounded-2xl border bg-card p-4 shadow-xs sm:p-5";
const panel = "min-w-0 rounded-lg border bg-card p-5 sm:p-6";
const heading = "font-display text-lg font-semibold tracking-tight";
const textLink =
    "inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold text-brand-leaf underline-offset-4 hover:underline";

// The workspace can remount the overview as soon as onboarding resolves.
const memberQueryOptions = {
    refetchOnMountOrArgChange: 5,
    refetchOnFocus: true,
    refetchOnReconnect: true,
};

function DashboardError({ error, retry }: { error: unknown; retry: () => void }) {
    const { t } = useI18n();
    return (
        <div className="space-y-3">
            <p role="alert" className="text-sm text-danger">
                {getApiError(error, t).message}
            </p>
            <Button variant="secondary" size="small" onClick={retry}>
                {t("accounts.retry")}
            </Button>
        </div>
    );
}

function TransferIssues({ issues, directory }: { issues: TransferIssue[]; directory: string }) {
    const { t, amount, value } = useRecordFormat();
    return (
        <section aria-labelledby="overview-issues" className={`${panel} lg:col-span-2`}>
            <h2 id="overview-issues" className={`${heading} flex items-center gap-2`}>
                <AlertTriangle size={18} aria-hidden="true" className="text-danger" />
                {t("overview.needsAttention")}
            </h2>
            <ul className="mt-3 divide-y">
                {issues.map((issue) => (
                    <li key={issue.id}>
                        <Link
                            to={`${directory}/${issue.id}`}
                            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-sm py-3 hover:bg-accent/60"
                        >
                            <span className="min-w-0">
                                <span className="block font-medium wrap-anywhere">
                                    {issue.bankName?.trim() || t("team.value.outbound_transfer")}
                                </span>
                                {issue.bankAccountLast4 && (
                                    <span className="block text-xs text-muted-foreground">
                                        •••• {issue.bankAccountLast4}
                                    </span>
                                )}
                            </span>
                            <span className="grid justify-items-end gap-1 text-right">
                                <span className="font-medium tabular-nums">{amount(issue)}</span>
                                <span className="rounded-md bg-danger-bg px-2 py-1 text-xs font-medium text-danger">
                                    {value(issue.status)}
                                </span>
                            </span>
                        </Link>
                    </li>
                ))}
            </ul>
        </section>
    );
}

function RecentTransactions({
    accountId,
    personal = false,
}: {
    accountId: string;
    personal?: boolean;
}) {
    const { t, amount, date, value } = useRecordFormat();
    const directory = personal
        ? myTransactionsDirectory(accountId)
        : transactionsDirectory(accountId);
    const { currentData, error, refetch } = useAccountTransactionsQuery(
        {
            accountId,
            personal,
            params: {
                page: 1,
                pageSize: personal ? 6 : 5,
                sortBy: "createdAt",
                sortDirection: "desc",
            },
        },
        personal ? memberQueryOptions : { refetchOnMountOrArgChange: true },
    );

    return (
        <section
            aria-labelledby="overview-recent"
            className={personal ? memberPanel : `${panel} lg:col-span-2`}
        >
            <header className="flex flex-wrap items-center justify-between gap-3">
                <h2 id="overview-recent" className={heading}>
                    {t("overview.recentTransactions")}
                </h2>
                <Link
                    to={directory}
                    className={textLink}
                    aria-label={t("overview.viewTransactions")}
                >
                    {personal ? t("overview.viewAll") : t("overview.viewTransactions")}
                    <ArrowRight size={16} aria-hidden="true" />
                </Link>
            </header>
            <div className="mt-4">
                {error ? (
                    <DashboardError error={error} retry={() => void refetch()} />
                ) : !currentData ? (
                    <p role="status" className="text-sm text-muted-foreground">
                        {t("overview.loadingTransactions")}
                    </p>
                ) : personal && currentData.items.length ? (
                    <MemberActivity items={currentData.items} directory={directory} />
                ) : currentData.items.length ? (
                    <ul className="divide-y border-t">
                        {currentData.items.map((row) => (
                            <li key={row.id}>
                                <Link
                                    to={`${directory}/${row.id}`}
                                    className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-sm py-3 hover:bg-accent/60 sm:grid-cols-[minmax(0,1fr)_minmax(0,auto)_auto]"
                                >
                                    <span className="min-w-0 space-y-0.5">
                                        <span className="block font-medium wrap-anywhere">
                                            {transactionTitle(t, row)}
                                        </span>
                                        <span className="block text-xs wrap-anywhere text-muted-foreground">
                                            {row.wallet.name}
                                        </span>
                                        <time
                                            dateTime={row.createdAt}
                                            className="block text-xs text-muted-foreground sm:hidden"
                                        >
                                            {date(row.createdAt)}
                                        </time>
                                    </span>
                                    <time
                                        dateTime={row.createdAt}
                                        className="hidden text-right text-xs text-muted-foreground sm:block"
                                    >
                                        {date(row.createdAt)}
                                    </time>
                                    <span className="grid justify-items-end gap-1 text-right">
                                        <span className="font-medium tabular-nums">
                                            {amount(row, { signDisplay: "exceptZero" })}
                                        </span>
                                        <span className="rounded-md bg-accent px-2 py-1 text-xs font-medium text-accent-foreground">
                                            {value(row.status)}
                                        </span>
                                    </span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p className="text-sm text-muted-foreground">{t("transactions.empty")}</p>
                )}
            </div>
        </section>
    );
}

export function MemberDashboard({ accountId, userId }: { accountId: string; userId?: string }) {
    const { t } = useI18n();
    const {
        currentData: cards,
        error,
        refetch,
    } = useMemberOverviewCardsQuery(accountId, memberQueryOptions);

    return (
        <div className="@container mt-6">
            <div className="grid items-start gap-5 @2xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
                <section aria-labelledby="overview-cards" className={memberPanel}>
                    <header className="mb-2 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                            <h2 id="overview-cards" className={heading}>
                                {t("accounts.navMyCards")}
                            </h2>
                            {cards && !error && (
                                <span className="rounded-md bg-accent px-2 py-0.5 text-xs font-semibold text-muted-foreground">
                                    {cards.length}
                                </span>
                            )}
                        </div>
                        <Link
                            to={myCardsDirectory(accountId)}
                            className={textLink}
                            aria-label={t("cards.showAll")}
                        >
                            {t("overview.viewAll")}
                            <ArrowRight size={16} aria-hidden="true" />
                        </Link>
                    </header>
                    {error ? (
                        <DashboardError error={error} retry={() => void refetch()} />
                    ) : !cards ? (
                        <p role="status" className="text-sm text-muted-foreground">
                            {t("overview.loadingCards")}
                        </p>
                    ) : cards.length ? (
                        <MemberCardList cards={cards} accountId={accountId} userId={userId} />
                    ) : (
                        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed px-5 py-10 text-center">
                            <CreditCard
                                size={32}
                                strokeWidth={1.5}
                                className="text-brand-leaf"
                                aria-hidden="true"
                            />
                            <p className="text-sm text-muted-foreground">
                                {t("cards.myCardsEmpty")}
                            </p>
                        </div>
                    )}
                </section>
                <RecentTransactions accountId={accountId} personal />
            </div>
        </div>
    );
}

export function AccountDashboard({
    accountId,
    canCreateWallet,
}: {
    accountId: string;
    canCreateWallet: boolean;
}) {
    const { t, amount } = useRecordFormat();
    const [creating, setCreating] = useState(false);
    const {
        currentData: summary,
        error,
        refetch,
    } = useAccountOverviewQuery(accountId, {
        refetchOnMountOrArgChange: true,
        refetchOnFocus: true,
        refetchOnReconnect: true,
    });
    const directory = transactionsDirectory(accountId);
    const walletsDirectory = `/app/accounts/${accountId}/wallets`;

    return (
        <div className="mt-6 grid items-stretch gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            {error ? (
                <section
                    aria-labelledby="overview-summary-error"
                    className={`${panel} space-y-3 lg:col-span-2`}
                >
                    <h2 id="overview-summary-error" className={heading}>
                        {t("overview.summary")}
                    </h2>
                    <DashboardError error={error} retry={() => void refetch()} />
                </section>
            ) : summary ? (
                <>
                    <section
                        aria-labelledby="overview-balance"
                        className={`${panel} flex flex-col lg:col-start-1 lg:row-start-1`}
                    >
                        <h2 id="overview-balance" className={`${heading} flex items-center gap-2`}>
                            <WalletCards size={18} aria-hidden="true" className="text-brand-leaf" />
                            {t("overview.availableBalance")}
                        </h2>
                        <p className="mt-4 font-display text-3xl font-semibold wrap-anywhere tracking-tight tabular-nums sm:text-4xl">
                            {amount(
                                { amount: summary.availableBalance, currency: summary.currency },
                                { currencyDisplay: "code" },
                            )}
                        </p>
                        <p className="mt-2 text-sm text-muted-foreground">
                            {t("overview.walletCount", { count: summary.walletCount })}
                        </p>
                        <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 pt-5">
                            {summary.walletCount === 0 && canCreateWallet && (
                                <Button size="small" onClick={() => setCreating(true)}>
                                    <Plus size={16} aria-hidden="true" />
                                    {t("wallets.action.create")}
                                </Button>
                            )}
                            <Link to={walletsDirectory} className={textLink}>
                                {t("overview.viewWallets")}
                                <ArrowRight size={16} aria-hidden="true" />
                            </Link>
                        </div>
                    </section>
                    {summary.transferIssues.length > 0 && (
                        <TransferIssues issues={summary.transferIssues} directory={directory} />
                    )}
                    <PendingTransfersSection
                        {...summary.pendingTransfers}
                        currency={summary.currency}
                        directory={directory}
                        className={`${panel} lg:col-span-2`}
                    />
                    <section
                        aria-labelledby="overview-purchases"
                        className={`${panel} lg:col-start-2 lg:row-start-1`}
                    >
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                            <h2 id="overview-purchases" className={heading}>
                                {t("overview.cardPurchases")}
                            </h2>
                            <p className="text-xs text-muted-foreground">
                                {t("overview.purchasePeriod")}
                            </p>
                        </div>
                        <p className="mt-2 text-2xl font-semibold wrap-anywhere tracking-tight tabular-nums">
                            {amount({
                                amount: summary.cardPurchases.total,
                                currency: summary.currency,
                            })}
                        </p>
                        {summary.cardPurchases.total === "0" ? (
                            <p className="mt-4 text-sm text-muted-foreground">
                                {t("overview.noPurchases")}
                            </p>
                        ) : (
                            <CardPurchasesChart
                                days={summary.cardPurchases.days}
                                currency={summary.currency}
                            />
                        )}
                    </section>
                    <CashFlowSection
                        flow={summary.cashFlow}
                        currency={summary.currency}
                        className={summary.walletCount > 1 ? panel : `${panel} lg:col-span-2`}
                    />
                    {summary.walletCount > 1 && (
                        <WalletBalancesSection
                            wallets={summary.walletBalances}
                            directory={walletsDirectory}
                            className={panel}
                        />
                    )}
                </>
            ) : (
                <p role="status" className={`${panel} text-sm text-muted-foreground lg:col-span-2`}>
                    {t("overview.loadingSummary")}
                </p>
            )}
            <RecentTransactions accountId={accountId} />
            {creating && canCreateWallet && (
                <WalletActionDialog
                    accountId={accountId}
                    action={{ type: "create" }}
                    onClose={() => setCreating(false)}
                    onSuccess={() => setCreating(false)}
                />
            )}
        </div>
    );
}
