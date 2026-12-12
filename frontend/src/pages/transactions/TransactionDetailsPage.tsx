import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { useAccountPermissions } from "@/features/accounts";
import { cardsDirectory } from "@/features/cards/cardLabels";
import { useRecordFormat } from "@/features/records/recordFormat";
import {
    myTransactionsDirectory,
    transactionsDirectory,
    transactionTitle,
} from "@/features/transactions/transactionLabels";
import {
    useAccountTransactionQuery,
    type AccountTransaction,
} from "@/features/transactions/transactionsApi";
import { getApiError } from "@/shared/api/apiError";
import { useI18n } from "@/shared/i18n/useI18n";
import { Button } from "@/shared/ui/button";
import { RecordHeader } from "@/shared/ui/record-header";

const relationLink = "font-medium text-brand-leaf underline-offset-4 hover:underline";

function TransactionDetails({ accountId, row }: { accountId: string; row: AccountTransaction }) {
    const { t, date, calendarDate, value, amount } = useRecordFormat();
    const { can } = useAccountPermissions(accountId);
    const { wallet, card } = row;
    const fieldValues: Record<string, ReactNode> = {
        [t("team.amount")]: <span className="tabular-nums">{amount(row)}</span>,
        [t("transactions.merchantAmount")]:
            row.merchantAmount != null && row.merchantCurrency
                ? amount({ amount: row.merchantAmount, currency: row.merchantCurrency })
                : null,
        [t("team.status")]: value(row.status),
        [t("team.type")]: value(row.type),
        [t("team.direction")]: value(row.direction),
        [t("team.createdAt")]: date(row.createdAt),
        [t("transactions.expectedArrival")]:
            row.status === "PROCESSING" && row.expectedArrivalDate
                ? calendarDate(row.expectedArrivalDate)
                : null,
        [t("team.wallet")]: wallet.deleted ? (
            wallet.name
        ) : (
            <Link to={`/app/accounts/${accountId}/wallets/${wallet.id}`} className={relationLink}>
                {wallet.name}
            </Link>
        ),
        [t("team.last4")]:
            card &&
            (can("account.cards.manage") && !card.deleted ? (
                <Link to={`${cardsDirectory(accountId)}/${card.id}`} className={relationLink}>
                    •••• {card.last4}
                </Link>
            ) : (
                `•••• ${card.last4}`
            )),
        [t("team.merchant")]: row.merchantName,
        [t("team.category")]: row.merchantCategory,
        [t("team.city")]: row.merchantCity,
        [t("team.country")]: row.merchantCountry,
        [t("team.bank")]: row.bankName,
        [t("transactions.bankAccount")]: row.bankAccountLast4 && `•••• ${row.bankAccountLast4}`,
        [t("transactions.paymentMethod")]: row.paymentMethod && value(row.paymentMethod),
        [t("team.recordId")]: <span className="font-mono">{row.id}</span>,
    };

    return (
        <>
            <RecordHeader title={transactionTitle(t, row)} actions={[]} />
            <dl className="grid gap-4 rounded-lg border bg-card p-5 sm:grid-cols-2 lg:grid-cols-3">
                {Object.entries(fieldValues)
                    .filter(([, field]) => field != null && field !== "")
                    .map(([label, field]) => (
                        <div className="min-w-0" key={label}>
                            <dt className="text-sm text-muted-foreground">{label}</dt>
                            <dd className="mt-1 text-sm font-medium wrap-anywhere">{field}</dd>
                        </div>
                    ))}
            </dl>
        </>
    );
}

export default function TransactionDetailsPage() {
    const { accountId = "", transactionId = "" } = useParams();
    const { t } = useI18n();
    const { state } = useLocation();
    const fromMyTransactions = state?.fromMyTransactions === true;
    const directory = fromMyTransactions
        ? myTransactionsDirectory(accountId)
        : transactionsDirectory(accountId);
    const walletReturn =
        typeof state?.walletReturn?.walletId === "string" ? state.walletReturn : undefined;
    const directorySearch =
        typeof state?.directorySearch === "string" && state.directorySearch.startsWith("?")
            ? state.directorySearch
            : "";
    const {
        currentData: transaction,
        error,
        refetch,
    } = useAccountTransactionQuery(
        { accountId, transactionId },
        { refetchOnMountOrArgChange: true },
    );
    const apiError = error && getApiError(error, t);

    return (
        <section className="space-y-5">
            <Link
                to={
                    walletReturn
                        ? {
                              pathname: `/app/accounts/${accountId}/wallets/${encodeURIComponent(walletReturn.walletId)}`,
                              search: walletReturn.search,
                          }
                        : `${directory}${directorySearch}`
                }
                state={walletReturn?.state}
                className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
            >
                <ArrowLeft size={16} aria-hidden="true" />
                {t(
                    walletReturn
                        ? "wallets.backToWallet"
                        : fromMyTransactions
                          ? "transactions.backToMyTransactions"
                          : "transactions.back",
                )}
            </Link>
            {apiError ? (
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
            ) : transaction ? (
                <TransactionDetails accountId={accountId} row={transaction} />
            ) : (
                <p role="status" className="text-sm text-muted-foreground">
                    {t("route.loading")}
                </p>
            )}
        </section>
    );
}
