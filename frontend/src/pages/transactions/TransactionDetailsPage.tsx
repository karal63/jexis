import { ArrowLeft } from "lucide-react";
import { useEffect } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { PaymentRecord } from "@/features/records/PaymentRecord";
import { cardsDirectory } from "@/features/cards/cardLabels";
import {
    myTransactionsDirectory,
    transactionsDirectory,
} from "@/features/transactions/transactionLabels";
import { TransactionReceipt } from "@/features/transactions/TransactionReceipt";
import { useAccountTransactionQuery } from "@/features/transactions/transactionsApi";
import { TransactionDisputeStatus } from "@/features/transactions/TransactionDispute";
import { useMemberReturn } from "@/features/members/useMemberReturn";
import { getApiError } from "@/shared/api/apiError";
import { useI18n } from "@/shared/i18n/useI18n";
import { Button } from "@/shared/ui/button";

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
    const authorizationReturn = state?.authorizationReturn;
    const back =
        typeof authorizationReturn?.to === "string" &&
        authorizationReturn.to.startsWith(`/app/accounts/${accountId}/`)
            ? {
                  to: authorizationReturn.to,
                  state: authorizationReturn.state,
                  label: t("authorizations.back"),
              }
            : (memberReturn ?? defaultBack);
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
        <section className="@container mx-auto max-w-5xl space-y-6">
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
                <PaymentRecord
                    key={transaction.id}
                    accountId={accountId}
                    payment={transaction}
                    receipt={<TransactionReceipt row={transaction} />}
                >
                    <TransactionDisputeStatus accountId={accountId} row={transaction} />
                </PaymentRecord>
            ) : (
                <p role="status" className="text-sm text-muted-foreground">
                    {t("route.loading")}
                </p>
            )}
        </section>
    );
}
