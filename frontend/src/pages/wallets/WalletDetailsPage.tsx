import { ArrowLeft, CircleX, Pencil, Send } from "lucide-react";
import { useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useAccountPermissions } from "@/features/accounts";
import { CardsTable } from "@/features/cards/CardsTable";
import { TransactionsTable } from "@/features/transactions/TransactionsTable";
import { WalletActionDialog } from "@/features/wallets/WalletActionDialog";
import { WalletWithdrawalDialog } from "@/features/wallets/WalletWithdrawalDialog";
import { formatWalletBalance } from "@/features/wallets/walletBalance";
import { useAccountWalletQuery, type Wallet, type WalletKey } from "@/features/wallets/walletsApi";
import { useMemberReturn } from "@/features/members/useMemberReturn";
import { getApiError } from "@/shared/api/apiError";
import { useI18n } from "@/shared/i18n/useI18n";
import { Button } from "@/shared/ui/button";
import { RecordHeader } from "@/shared/ui/record-header";
import { RecordTabs } from "@/shared/ui/record-tabs";

function WalletDetails({
    wallet,
    accountId,
    directory,
    backState,
}: {
    wallet: Wallet;
    accountId: string;
    directory: string;
    backState?: unknown;
}) {
    const { t, locale } = useI18n();
    const { can } = useAccountPermissions(accountId);
    const canManage = can("account.wallets.manage");
    const canManageCards = can("account.cards.manage");
    const location = useLocation();
    const tabParams = new URLSearchParams(location.search);
    const activeTab = canManageCards && tabParams.get("tab") === "cards" ? "cards" : "transactions";
    tabParams.delete("tab");
    const transactionsSearch = tabParams.toString();
    tabParams.set("tab", "cards");
    const cardsSearch = tabParams.toString();
    const navigate = useNavigate();
    const [action, setAction] = useState<"withdraw" | "rename" | "close" | null>(null);
    const dates = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });

    return (
        <>
            <RecordHeader
                title={wallet.name}
                actions={[
                    canManage && {
                        label: t("wallets.action.withdraw"),
                        icon: <Send aria-hidden="true" size={16} />,
                        onSelect: () => setAction("withdraw"),
                    },
                    canManage && {
                        label: t("wallets.action.rename"),
                        icon: <Pencil aria-hidden="true" size={16} />,
                        onSelect: () => setAction("rename"),
                    },
                    canManage && {
                        label: t("wallets.action.close"),
                        icon: <CircleX aria-hidden="true" size={16} />,
                        destructive: true,
                        onSelect: () => setAction("close"),
                    },
                ]}
            />
            <dl className="grid gap-5 rounded-lg border bg-card p-5 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                    <dt className="text-sm text-muted-foreground">{t("wallets.balance")}</dt>
                    <dd className="mt-1 break-words font-display text-xl font-bold tabular-nums">
                        {formatWalletBalance(wallet, locale)}
                    </dd>
                </div>
                <div>
                    <dt className="text-sm text-muted-foreground">{t("team.currency")}</dt>
                    <dd className="mt-1 text-sm font-medium">{wallet.currency}</dd>
                </div>
                <div>
                    <dt className="text-sm text-muted-foreground">{t("team.createdAt")}</dt>
                    <dd className="mt-1 text-sm font-medium">
                        {dates.format(new Date(wallet.createdAt))}
                    </dd>
                </div>
                <div>
                    <dt className="text-sm text-muted-foreground">{t("wallets.updatedAt")}</dt>
                    <dd className="mt-1 text-sm font-medium">
                        {dates.format(new Date(wallet.updatedAt))}
                    </dd>
                </div>
            </dl>
            <RecordTabs
                label={t("wallets.activity")}
                active={activeTab}
                state={location.state}
                tabs={[
                    {
                        id: "transactions",
                        label: t("accounts.navTransactions"),
                        to: { pathname: location.pathname, search: transactionsSearch },
                    },
                    ...(canManageCards
                        ? [
                              {
                                  id: "cards",
                                  label: t("accounts.navCards"),
                                  to: { pathname: location.pathname, search: cardsSearch },
                              },
                          ]
                        : []),
                ]}
            />
            {activeTab === "cards" ? (
                <CardsTable accountId={accountId} walletId={wallet.id} fromWallet />
            ) : (
                <TransactionsTable accountId={accountId} walletId={wallet.id} fromWallet />
            )}
            {action === "withdraw" && canManage && (
                <WalletWithdrawalDialog
                    accountId={accountId}
                    wallet={wallet}
                    onClose={() => setAction(null)}
                />
            )}
            {action && action !== "withdraw" && canManage && (
                <WalletActionDialog
                    key={action}
                    accountId={accountId}
                    action={{ type: action, wallet }}
                    onClose={() => setAction(null)}
                    onSuccess={() => {
                        setAction(null);
                        if (action === "close")
                            navigate(directory, { replace: true, state: backState });
                    }}
                />
            )}
        </>
    );
}

export default function WalletDetailsPage() {
    const memberReturn = useMemberReturn();
    const { accountId = "", walletId = "" } = useParams();
    const { t } = useI18n();
    const location = useLocation();
    const directorySearch =
        typeof location.state?.directorySearch === "string" &&
        location.state.directorySearch.startsWith("?")
            ? location.state.directorySearch
            : "";
    const directory = memberReturn?.to ?? `/app/accounts/${accountId}/wallets${directorySearch}`;
    const key: WalletKey = { accountId, walletId };
    const {
        currentData: wallet,
        error,
        refetch,
    } = useAccountWalletQuery(key, {
        refetchOnMountOrArgChange: true,
        pollingInterval: 15000,
        skipPollingIfUnfocused: true,
    });
    const apiError = error && getApiError(error, t);
    const walletUnavailable = [401, 403, 404].some((status) => apiError?.status === status);

    return (
        <section className="space-y-5">
            <Link
                to={directory}
                state={memberReturn?.state}
                className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
            >
                <ArrowLeft size={16} aria-hidden="true" />
                {memberReturn?.label ?? t("wallets.back")}
            </Link>
            {wallet && !walletUnavailable ? (
                <WalletDetails
                    key={walletId}
                    wallet={wallet}
                    accountId={accountId}
                    directory={directory}
                    backState={memberReturn?.state}
                />
            ) : apiError ? (
                <div className="flex flex-wrap items-center gap-3">
                    <p role="alert" className="text-sm text-danger">
                        {apiError.message}
                    </p>
                    {apiError.status !== 404 && (
                        <Button variant="secondary" size="small" onClick={() => void refetch()}>
                            {t("accounts.retry")}
                        </Button>
                    )}
                </div>
            ) : (
                <p role="status" className="text-sm text-muted-foreground">
                    {t("route.loading")}
                </p>
            )}
        </section>
    );
}
