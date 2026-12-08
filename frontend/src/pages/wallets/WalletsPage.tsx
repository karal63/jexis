import { Plus } from "lucide-react";
import { useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useAccountPermissions } from "@/features/accounts";
import { WalletActionDialog } from "@/features/wallets/WalletActionDialog";
import { formatWalletBalance } from "@/features/wallets/walletBalance";
import { useAccountWalletsQuery, type Wallet } from "@/features/wallets/walletsApi";
import { useI18n } from "@/shared/i18n/useI18n";
import { useServerList, type ListColumn } from "@/shared/lib/useServerList";
import { Button } from "@/shared/ui/button";
import { ServerList } from "@/shared/ui/server-list";

export default function WalletsPage() {
    const { accountId = "" } = useParams();
    const { t, locale } = useI18n();
    const location = useLocation();
    const navigate = useNavigate();
    const { can } = useAccountPermissions(accountId);
    const canManage = can("account.wallets.manage");
    const [creating, setCreating] = useState(false);
    const dates = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });
    const detailsState = { directorySearch: location.search };
    const columns: ListColumn<Wallet>[] = [
        {
            id: "name",
            label: t("wallets.name"),
            sortBy: "name",
            render: (wallet) => (
                <Link
                    to={wallet.id}
                    state={detailsState}
                    className="font-semibold text-brand-leaf underline-offset-4 hover:underline focus-visible:outline-ring"
                >
                    {wallet.name}
                </Link>
            ),
        },
        {
            id: "balance",
            label: t("wallets.balance"),
            sortBy: "balance",
            render: (wallet) => (
                <span className="tabular-nums">{formatWalletBalance(wallet, locale)}</span>
            ),
        },
        {
            id: "currency",
            label: t("team.currency"),
            render: (wallet) => wallet.currency,
        },
        {
            id: "createdAt",
            label: t("team.createdAt"),
            sortBy: "createdAt",
            render: (wallet) => dates.format(new Date(wallet.createdAt)),
        },
    ];
    const state = useServerList({
        columns,
        defaultSort: { sortBy: "name", sortDirection: "asc" },
    });
    const result = useAccountWalletsQuery(
        { accountId, params: state.query },
        { refetchOnMountOrArgChange: true },
    );

    return (
        <section className="space-y-5">
            <header className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="font-display text-2xl font-bold tracking-tight">
                    {t("wallets.title")}
                </h1>
                {canManage && (
                    <Button size="small" onClick={() => setCreating(true)}>
                        <Plus size={16} aria-hidden="true" />
                        {t("wallets.action.create")}
                    </Button>
                )}
            </header>
            <ServerList
                label={t("wallets.title")}
                columns={columns}
                state={state}
                result={result}
                searchPlaceholder={t("wallets.search")}
                empty={t("wallets.empty")}
            />
            {creating && canManage && (
                <WalletActionDialog
                    accountId={accountId}
                    action={{ type: "create" }}
                    onClose={() => setCreating(false)}
                    onSuccess={(wallet) => {
                        setCreating(false);
                        if (wallet) navigate(wallet.id, { state: detailsState });
                    }}
                />
            )}
        </section>
    );
}
