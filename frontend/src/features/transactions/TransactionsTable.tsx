import { Link, useLocation } from "react-router-dom";
import { useRecordFormat } from "@/features/records/recordFormat";
import { transactionFilters, transactionsDirectory, transactionTitle } from "./transactionLabels";
import { useAccountTransactionsQuery, type AccountTransaction } from "./transactionsApi";
import { useServerList, type ListColumn } from "@/shared/lib/useServerList";
import { ServerList } from "@/shared/ui/server-list";

export function TransactionsTable({
    accountId,
    walletId,
    fromWallet,
}: {
    accountId: string;
    walletId?: string;
    fromWallet?: boolean;
}) {
    const { search, state: parentState } = useLocation();
    const detailsState = fromWallet
        ? { walletReturn: { walletId, search, state: parentState } }
        : { directorySearch: search };
    const { t, date, value, amount } = useRecordFormat();
    const directory = transactionsDirectory(accountId);
    const columns: ListColumn<AccountTransaction>[] = [
        {
            id: "transaction",
            label: t("transactions.transaction"),
            render: (row) => (
                <Link
                    to={`${directory}/${row.id}`}
                    state={detailsState}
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
    const visibleColumns = fromWallet ? columns.filter(({ id }) => id !== "wallet") : columns;
    const filters = transactionFilters(t);
    const state = useServerList({
        columns: visibleColumns,
        filters,
        defaultSort: { sortBy: "createdAt", sortDirection: "desc" },
        paramPrefix: fromWallet ? "transactions." : undefined,
    });
    const result = useAccountTransactionsQuery(
        { accountId, params: { ...state.query, walletId } },
        {
            refetchOnMountOrArgChange: true,
            pollingInterval: fromWallet ? 15000 : 0,
            skipPollingIfUnfocused: true,
        },
    );

    return (
        <ServerList
            label={t("accounts.navTransactions")}
            columns={visibleColumns}
            filters={filters}
            state={state}
            result={result}
            searchPlaceholder={t("transactions.search")}
            empty={t("transactions.empty")}
        />
    );
}
