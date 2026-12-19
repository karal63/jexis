import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { cn } from "@/shared/lib/utils";
import { TransactionStatusBadge } from "./TransactionReceipt";
import { useRecordFormat } from "@/features/records/recordFormat";
import {
    myTransactionsDirectory,
    transactionFilters,
    transactionsDirectory,
    transactionTitle,
} from "./transactionLabels";
import { useAccountTransactionsQuery, type AccountTransaction } from "./transactionsApi";
import { useServerList, type ListColumn } from "@/shared/lib/useServerList";
import { ServerList } from "@/shared/ui/server-list";

function DirectionIcon({ credit }: { credit: boolean }) {
    const Icon = credit ? ArrowDownLeft : ArrowUpRight;
    return (
        <span
            className={cn(
                "hidden size-8 shrink-0 place-items-center rounded-full @4xl/list:grid",
                credit ? "bg-brand-leaf/10 text-brand-leaf" : "bg-muted text-foreground",
            )}
        >
            <Icon size={17} aria-hidden="true" />
        </span>
    );
}

export function TransactionsTable({
    accountId,
    walletId,
    fromWallet,
    personal = false,
    funding = false,
}: {
    accountId: string;
    walletId?: string;
    fromWallet?: boolean;
    personal?: boolean;
    funding?: boolean;
}) {
    const { search, state: parentState } = useLocation();
    const detailsState = fromWallet
        ? { walletReturn: { walletId, search, state: parentState } }
        : { directorySearch: search, fromMyTransactions: personal };
    const { t, date, value, amount } = useRecordFormat();
    const directory = personal
        ? myTransactionsDirectory(accountId)
        : transactionsDirectory(accountId);
    const amountColumn: ListColumn<AccountTransaction> = {
        id: "amount",
        label: t("team.amount"),
        render: (row) =>
            fromWallet ? (
                <span
                    className={cn(
                        "font-semibold tabular-nums @3xl/list:whitespace-nowrap",
                        row.direction === "CREDIT" &&
                            row.status === "COMPLETED" &&
                            "text-brand-leaf",
                    )}
                >
                    {amount(row, {
                        signDisplay:
                            row.direction === "CREDIT" && row.status !== "COMPLETED"
                                ? "auto"
                                : "exceptZero",
                    })}
                </span>
            ) : (
                <span className="font-medium tabular-nums">{amount(row)}</span>
            ),
    };
    const columns: ListColumn<AccountTransaction>[] = [
        {
            id: "transaction",
            label: t("transactions.transaction"),
            render: (row) => (
                <Link
                    to={`${directory}/${row.id}`}
                    state={detailsState}
                    className={cn(
                        "font-semibold text-brand-leaf underline-offset-4 hover:underline focus-visible:outline-ring",
                        fromWallet && "inline-flex items-center gap-3 wrap-anywhere",
                    )}
                >
                    {fromWallet && <DirectionIcon credit={row.direction === "CREDIT"} />}
                    {transactionTitle(t, row)}
                    {funding && row.bankAccountLast4 && (
                        <span className="font-normal text-muted-foreground">
                            {" "}
                            •••• {row.bankAccountLast4}
                        </span>
                    )}
                </Link>
            ),
        },
        ...(fromWallet ? [] : [amountColumn]),
        {
            id: "status",
            label: t("team.status"),
            sortBy: "status",
            render: (row) =>
                fromWallet ? (
                    <TransactionStatusBadge status={row.status} />
                ) : (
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
        ...(personal
            ? [
                  {
                      id: "card",
                      label: t("team.last4"),
                      render: (row: AccountTransaction) => row.card && `•••• ${row.card.last4}`,
                  },
              ]
            : []),
        {
            id: "createdAt",
            label: t("team.createdAt"),
            sortBy: "createdAt",
            render: (row) => date(row.createdAt),
        },
    ];
    const fundingColumns: ListColumn<AccountTransaction>[] = [
        ...columns.filter(({ id }) => id === "transaction" || id === "status"),
        {
            id: "method",
            label: t("transactions.paymentMethod"),
            render: (row) => value(row.paymentMethod),
        },
        ...columns.filter(({ id }) => id === "createdAt"),
        amountColumn,
    ];
    const visibleColumns = funding
        ? fundingColumns
        : fromWallet
          ? [...columns.filter(({ id }) => id !== "wallet"), amountColumn]
          : columns;
    const filters = transactionFilters(t, personal).filter(
        ({ name }) => !funding || name === "status",
    );
    const state = useServerList({
        columns: visibleColumns,
        filters,
        defaultSort: { sortBy: "createdAt", sortDirection: "desc" },
        paramPrefix: funding ? "funding." : fromWallet ? "transactions." : undefined,
    });
    const result = useAccountTransactionsQuery(
        {
            accountId,
            params: {
                ...state.query,
                walletId,
                ...(funding ? { type: "INBOUND_TRANSFER", direction: "CREDIT" } : {}),
            },
            personal: personal || undefined,
        },
        {
            refetchOnMountOrArgChange: true,
            pollingInterval: fromWallet ? 15000 : 0,
            skipPollingIfUnfocused: true,
        },
    );

    return (
        <ServerList
            label={t(
                funding
                    ? "wallets.funding"
                    : personal
                      ? "accounts.navMyTransactions"
                      : "accounts.navTransactions",
            )}
            columns={visibleColumns}
            stackedOrder={
                funding
                    ? ["transaction", "amount", "method", "status", "createdAt"]
                    : fromWallet
                      ? ["transaction", "amount", "type", "status", "createdAt", "direction"]
                      : undefined
            }
            filters={filters}
            state={state}
            result={result}
            searchPlaceholder={t(
                fromWallet
                    ? "wallets.searchTransactions"
                    : personal
                      ? "transactions.mySearch"
                      : "transactions.search",
            )}
            empty={t(
                funding
                    ? "wallets.funding.empty"
                    : personal
                      ? "transactions.myEmpty"
                      : "transactions.empty",
            )}
        />
    );
}
