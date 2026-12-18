import { ArrowLeft, ShieldAlert } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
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
import {
    ReportUnauthorizedDialog,
    TransactionDisputeStatus,
} from "@/features/transactions/TransactionDispute";
import { useMemberReturn } from "@/features/members/useMemberReturn";
import { getApiError } from "@/shared/api/apiError";
import { useI18n } from "@/shared/i18n/useI18n";
import { Button } from "@/shared/ui/button";
import { RecordFields } from "@/shared/ui/record-fields";
import { RecordHeader } from "@/shared/ui/record-header";

const relationLink = "font-medium text-brand-leaf underline-offset-4 hover:underline";

function TransactionDetails({ accountId, row }: { accountId: string; row: AccountTransaction }) {
    const { t, date, calendarDate, value, amount } = useRecordFormat();
    const { can } = useAccountPermissions(accountId);
    const { wallet, card } = row;
    const [reporting, setReporting] = useState(false);
    const canReport =
        card &&
        row.type === "CARD_TRANSACTION" &&
        row.direction === "DEBIT" &&
        row.status === "COMPLETED" &&
        (!row.dispute ||
            (row.dispute.reason === "fraudulent" &&
                ["NEEDS_RESPONSE", "WARNING_NEEDS_RESPONSE", "SUBMISSION_FAILED"].includes(
                    row.dispute.status,
                )));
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
        [t("team.wallet")]:
            wallet.deleted || !can("account.wallets.view") ? (
                wallet.name
            ) : (
                <Link
                    to={`/app/accounts/${accountId}/wallets/${wallet.id}`}
                    className={relationLink}
                >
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
            <RecordHeader
                title={transactionTitle(t, row)}
                actions={
                    canReport
                        ? [
                              {
                                  label: t("disputes.report"),
                                  onSelect: () => setReporting(true),
                                  icon: <ShieldAlert size={16} aria-hidden="true" />,
                              },
                          ]
                        : []
                }
            />
            <RecordFields fields={fieldValues} />
            <TransactionDisputeStatus row={row} />
            {reporting && (
                <ReportUnauthorizedDialog
                    accountId={accountId}
                    row={row}
                    onClose={() => setReporting(false)}
                />
            )}
        </>
    );
}

export default function TransactionDetailsPage({ personal = false }: { personal?: boolean }) {
    const memberReturn = useMemberReturn();
    const { accountId = "", transactionId = "" } = useParams();
    const { t } = useI18n();
    const { state } = useLocation();
    const fromMyTransactions = personal || state?.fromMyTransactions === true;
    const directory = fromMyTransactions
        ? myTransactionsDirectory(accountId)
        : transactionsDirectory(accountId);
    const walletReturn =
        typeof state?.walletReturn?.walletId === "string" ? state.walletReturn : undefined;
    const cardReturn = typeof state?.cardReturn?.cardId === "string" ? state.cardReturn : undefined;
    const directorySearch =
        typeof state?.directorySearch === "string" && state.directorySearch.startsWith("?")
            ? state.directorySearch
            : "";
    const defaultBack = cardReturn
        ? {
              to: {
                  pathname: `${cardsDirectory(accountId)}/${encodeURIComponent(cardReturn.cardId)}/transactions`,
                  search: cardReturn.search,
              },
              state: cardReturn.state,
              label: t("cards.backToCard"),
          }
        : walletReturn
          ? {
                to: {
                    pathname: `/app/accounts/${accountId}/wallets/${encodeURIComponent(walletReturn.walletId)}`,
                    search: walletReturn.search,
                },
                state: walletReturn.state,
                label: t("wallets.backToWallet"),
            }
          : {
                to: `${directory}${directorySearch}`,
                state: undefined,
                label: t(
                    fromMyTransactions ? "transactions.backToMyTransactions" : "transactions.back",
                ),
            };
    const back = memberReturn ?? defaultBack;
    const {
        currentData: transaction,
        error,
        refetch,
    } = useAccountTransactionQuery(
        { accountId, transactionId, personal },
        { refetchOnMountOrArgChange: true, refetchOnFocus: true },
    );
    const disputeStatus = transaction?.dispute?.status;
    useEffect(() => {
        if (disputeStatus !== "SUBMISSION_PENDING" && disputeStatus !== "UNDER_REVIEW") return;
        const timer = window.setInterval(
            () => {
                if (document.visibilityState === "visible") void refetch();
            },
            disputeStatus === "SUBMISSION_PENDING" ? 3000 : 30000,
        );
        return () => window.clearInterval(timer);
    }, [disputeStatus, refetch]);
    const apiError = error && getApiError(error, t);

    return (
        <section className="space-y-5">
            <Link
                to={back.to}
                state={back.state}
                className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
            >
                <ArrowLeft size={16} aria-hidden="true" />
                {back.label}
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
                <TransactionDetails key={transaction.id} accountId={accountId} row={transaction} />
            ) : (
                <p role="status" className="text-sm text-muted-foreground">
                    {t("route.loading")}
                </p>
            )}
        </section>
    );
}
