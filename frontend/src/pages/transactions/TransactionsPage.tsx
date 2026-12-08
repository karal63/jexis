import { Link, useLocation, useParams } from "react-router-dom";
import { useRecordFormat } from "@/features/records/recordFormat";
import {
    transactionFilters,
    transactionsDirectory,
    transactionTitle,
} from "@/features/transactions/transactionLabels";
import {
    useAccountTransactionsQuery,
    type AccountTransaction,
} from "@/features/transactions/transactionsApi";
import { useAccountWalletQuery } from "@/features/wallets/walletsApi";
import { useServerList, type ListColumn } from "@/shared/lib/useServerList";
import { ServerList } from "@/shared/ui/server-list";

export default function TransactionsPage() {
    const { accountId = "" } = useParams();
    const { search } = useLocation();
    const walletId = new URLSearchParams(search).get("walletId") || undefined;
    const { t, date, value, amount } = useRecordFormat();
    const directory = transactionsDirectory(accountId);
    const { currentData: wallet } = useAccountWalletQuery(
        { accountId, walletId: walletId ?? "" },
        { skip: !walletId },
    );
    const columns: ListColumn<AccountTransaction>[] = [
        {
            id: "transaction",
            label: t("transactions.transaction"),
            render: (row) => (
                <Link
                    to={`${directory}/${row.id}`}
                    state={{ directorySearch: search }}
                    className="font-semibold text-brand-leaf underline-offset-4 hover:underline focus-visible:outline-ring"
                >
                    {transactionTitle(t, row)}
                </Link>
            ),
        },
        {
            id: "amount",
            label: t("team.amount"),
            render: (row) => <span className="font-medium tabular-nums">{amount(row)}</span>,
        },
        {
            id: "status",
            label: t("team.status"),
            sortBy: "status",
            render: (row) => (
                <span className="inline-flex rounded-md bg-accent px-2 py-1 text-xs font-medium text-accent-foreground">
                    {value(row.status)}
                </span>
            ),
        },
        { id: "type", label: t("team.type"), sortBy: "type", render: (row) => value(row.type) },
        {
            id: "direction",
            label: t("team.direction"),
            sortBy: "direction",
            render: (row) => value(row.direction),
        },
        { id: "wallet", label: t("team.wallet"), render: (row) => row.wallet.name },
        {
            id: "createdAt",
            label: t("team.createdAt"),
            sortBy: "createdAt",
            render: (row) => date(row.createdAt),
        },
    ];
    const filters = transactionFilters(t);
    const state = useServerList({
        columns,
        filters,
        defaultSort: { sortBy: "createdAt", sortDirection: "desc" },
    });
    const result = useAccountTransactionsQuery(
        { accountId, params: { ...state.query, walletId } },
        { refetchOnMountOrArgChange: true },
    );

    return (
        <section className="space-y-5">
            <h1 className="font-display text-2xl font-bold tracking-tight">
                {t("accounts.navTransactions")}
            </h1>
            {walletId && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
                    {wallet ? (
                        <Link
                            to={`/app/accounts/${accountId}/wallets/${wallet.id}`}
                            className="rounded-md bg-accent px-3 py-1.5 font-medium text-accent-foreground hover:underline"
                        >
                            {wallet.name}
                        </Link>
                    ) : (
                        <span className="text-muted-foreground">{t("team.wallet")}</span>
                    )}
                    <Link
                        to={directory}
                        className="font-medium text-brand-leaf underline-offset-4 hover:underline"
                    >
                        {t("transactions.showAll")}
                    </Link>
                </div>
            )}
            <ServerList
                label={t("accounts.navTransactions")}
                columns={columns}
                filters={filters}
                state={state}
                result={result}
                searchPlaceholder={t("transactions.search")}
                empty={t("transactions.empty")}
            />
        </section>
    );
}
