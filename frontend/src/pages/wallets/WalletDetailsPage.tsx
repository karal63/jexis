import {
    ArrowLeft,
    ArrowLeftRight,
    CircleX,
    CreditCard,
    Landmark,
    Pencil,
    Wallet as WalletIcon,
} from "lucide-react";
import { useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useAccountPermissions } from "@/features/accounts";
import { CardsTable } from "@/features/cards/CardsTable";
import { TransactionsTable } from "@/features/transactions/TransactionsTable";
import { WalletActionDialog } from "@/features/wallets/WalletActionDialog";
import { WalletWithdrawalDialog } from "@/features/wallets/WalletWithdrawalDialog";
import { WalletDepositDialog } from "@/features/wallets/WalletDepositDialog";
import { WalletOverview } from "@/features/wallets/WalletOverview";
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
    const { t } = useI18n();
    const { can } = useAccountPermissions(accountId);
    const canManage = can("account.wallets.manage");
    const canManageCards = can("account.cards.manage");
    const location = useLocation();
    const tabParams = new URLSearchParams(location.search);
    const tab = tabParams.get("tab");
    const activeTab =
        canManageCards && tab === "cards"
            ? "cards"
            : tab === "funding"
              ? "funding"
              : "transactions";
    tabParams.delete("tab");
    const transactionsSearch = tabParams.toString();
    tabParams.set("tab", "cards");
    const cardsSearch = tabParams.toString();
    tabParams.set("tab", "funding");
    const funding = { pathname: location.pathname, search: tabParams.toString() };
    const navigate = useNavigate();
    const [action, setAction] = useState<"deposit" | "withdraw" | "rename" | "close" | null>(null);

    return (
        <>
            <RecordHeader
                title={wallet.name}
                avatar={
                    <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-leaf/10 text-brand-leaf sm:size-12">
                        <WalletIcon size={24} strokeWidth={1.75} aria-hidden="true" />
                    </span>
                }
                actions={[
                    canManage && {
                        label: t("wallets.action.rename"),
                        icon: <Pencil aria-hidden="true" size={16} />,
                        onSelect: () => setAction("rename"),
                    },
                    canManage && {
                        label: t("wallets.action.close"),
                        icon: <CircleX aria-hidden="true" size={16} />,
                        destructive: true,
                        overflow: true,
                        onSelect: () => setAction("close"),
                    },
                ]}
            />
            <WalletOverview
                wallet={wallet}
                onDeposit={canManage ? () => setAction("deposit") : undefined}
                onWithdraw={canManage ? () => setAction("withdraw") : undefined}
            />
            <RecordTabs
                label={t("wallets.activity")}
                active={activeTab}
                state={location.state}
                tabs={[
                    {
                        id: "transactions",
                        icon: ArrowLeftRight,
                        label: t("accounts.navTransactions"),
                        to: { pathname: location.pathname, search: transactionsSearch },
                    },
                    {
                        id: "funding",
                        icon: Landmark,
                        label: t("wallets.funding"),
                        to: funding,
                    },
                    ...(canManageCards
                        ? [
                              {
                                  id: "cards",
                                  icon: CreditCard,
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
                <TransactionsTable
                    key={activeTab}
                    accountId={accountId}
                    walletId={wallet.id}
                    fromWallet
                    funding={activeTab === "funding"}
                />
            )}
            {action === "deposit" && canManage && (
                <WalletDepositDialog
                    accountId={accountId}
                    wallet={wallet}
                    onClose={() => setAction(null)}
                    onHistory={() => {
                        setAction(null);
                        navigate(funding, { state: location.state });
                    }}
                />
            )}
            {action === "withdraw" && canManage && (
                <WalletWithdrawalDialog
                    accountId={accountId}
                    wallet={wallet}
                    onClose={() => setAction(null)}
                />
            )}
            {(action === "rename" || action === "close") && canManage && (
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
        <section className="@container mx-auto max-w-5xl space-y-5">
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
                    key={`${accountId}/${walletId}`}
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
