import { ArrowLeft, ArrowLeftRight, ChevronRight, Landmark, Wallet } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { useAccountPermissions } from "@/features/accounts";
import { cardsDirectory } from "@/features/cards/cardLabels";
import { useRecordFormat } from "@/features/records/recordFormat";
import {
    myTransactionsDirectory,
    transactionsDirectory,
} from "@/features/transactions/transactionLabels";
import { TransactionReceipt } from "@/features/transactions/TransactionReceipt";
import {
    useAccountTransactionQuery,
    type AccountTransaction,
} from "@/features/transactions/transactionsApi";
import { TransactionDisputeStatus } from "@/features/transactions/TransactionDispute";
import { useMemberReturn } from "@/features/members/useMemberReturn";
import { getApiError } from "@/shared/api/apiError";
import { useI18n } from "@/shared/i18n/useI18n";
import { Button } from "@/shared/ui/button";

function PaymentDetail({
    icon,
    label,
    children,
    to,
}: {
    icon: ReactNode;
    label: string;
    children: ReactNode;
    to?: string;
}) {
    const content = (
        <>
            <span
                className="grid w-12 shrink-0 place-items-center text-brand-leaf"
                aria-hidden="true"
            >
                {icon}
            </span>
            <div className="min-w-0 flex-1 wrap-anywhere">
                <p className="text-sm text-muted-foreground">{label}</p>
                <p className="mt-0.5 font-semibold">{children}</p>
            </div>
            {to && (
                <ChevronRight
                    className="shrink-0 text-muted-foreground"
                    aria-hidden="true"
                    size={18}
                />
            )}
        </>
    );

    return to ? (
        <Link
            to={to}
            className="flex items-center gap-4 rounded-lg py-3 transition-colors hover:bg-accent focus-visible:outline-ring"
        >
            {content}
        </Link>
    ) : (
        <div className="flex items-center gap-4 py-3">{content}</div>
    );
}

function PaymentDetails({ accountId, row }: { accountId: string; row: AccountTransaction }) {
    const { t, value } = useRecordFormat();
    const { can } = useAccountPermissions(accountId);
    const { wallet, card, bankName, bankAccountLast4, paymentMethod } = row;

    return (
        <section className="pb-5 last:pb-0">
            <h2 className="mb-2 font-display text-lg font-bold tracking-tight">
                {t("transactions.paymentDetails")}
            </h2>

            <PaymentDetail
                icon={<Wallet size={28} strokeWidth={1.6} />}
                label={t("team.wallet")}
                to={
                    !wallet.deleted && can("account.wallets.view")
                        ? `/app/accounts/${accountId}/wallets/${wallet.id}`
                        : undefined
                }
            >
                {wallet.name}
            </PaymentDetail>
            {card && (
                <PaymentDetail
                    icon={
                        <span className="relative h-8 w-12 overflow-hidden rounded-md bg-linear-to-br from-[#477b58] to-[#142c20] shadow-sm">
                            <span className="absolute -top-3 -right-6 size-14 rounded-full border border-white/25 ring-4 ring-white/10" />
                            <span className="absolute top-2 left-2 h-1.5 w-2 rounded-[2px] bg-[#ebd8a4]" />
                        </span>
                    }
                    label={t("team.value.card")}
                    to={
                        !card.deleted && can("account.cards.manage")
                            ? `${cardsDirectory(accountId)}/${card.id}`
                            : undefined
                    }
                >
                    •••• {card.last4}
                </PaymentDetail>
            )}
            {(bankName || bankAccountLast4) && (
                <PaymentDetail
                    icon={<Landmark size={26} strokeWidth={1.6} />}
                    label={bankAccountLast4 ? t("transactions.bankAccount") : t("team.bank")}
                >
                    {bankName && (row.merchantName?.trim() || !bankAccountLast4) && (
                        <span>{bankName} </span>
                    )}
                    {bankAccountLast4 && (
                        <span className="whitespace-nowrap">•••• {bankAccountLast4}</span>
                    )}
                </PaymentDetail>
            )}
            {paymentMethod && !(card && paymentMethod === "CARD") && (
                <PaymentDetail
                    icon={<ArrowLeftRight size={24} />}
                    label={t("transactions.paymentMethod")}
                >
                    {value(paymentMethod)}
                </PaymentDetail>
            )}
        </section>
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
                <div
                    key={transaction.id}
                    className="grid items-start gap-8 @2xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] @5xl:gap-16"
                >
                    <TransactionReceipt row={transaction} />
                    <div className="min-w-0 divide-y @2xl:pt-3">
                        <PaymentDetails accountId={accountId} row={transaction} />
                        <TransactionDisputeStatus accountId={accountId} row={transaction} />
                    </div>
                </div>
            ) : (
                <p role="status" className="text-sm text-muted-foreground">
                    {t("route.loading")}
                </p>
            )}
        </section>
    );
}
