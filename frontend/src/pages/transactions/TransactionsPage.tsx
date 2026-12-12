import { Link, useLocation, useParams } from "react-router-dom";
import { AuthorizationRecords } from "@/features/records/FinancialRecords";
import {
    myTransactionsDirectory,
    transactionsDirectory,
} from "@/features/transactions/transactionLabels";
import { TransactionsTable } from "@/features/transactions/TransactionsTable";
import { useMyAuthorizationsQuery } from "@/features/transactions/transactionsApi";
import { useAccountWalletQuery } from "@/features/wallets/walletsApi";
import { useI18n } from "@/shared/i18n/useI18n";
import { RecordTabs } from "@/shared/ui/record-tabs";

export default function TransactionsPage({
    personal,
}: {
    personal?: "transactions" | "authorizations";
}) {
    const { accountId = "" } = useParams();
    const { search } = useLocation();
    const walletId = personal
        ? undefined
        : new URLSearchParams(search).get("walletId") || undefined;
    const { t } = useI18n();
    const directory = transactionsDirectory(accountId);
    const personalDirectory = myTransactionsDirectory(accountId);
    const { currentData: wallet } = useAccountWalletQuery(
        { accountId, walletId: walletId ?? "" },
        { skip: !walletId },
    );

    return (
        <section className="space-y-5">
            <h1 className="font-display text-2xl font-bold tracking-tight">
                {t(personal ? "accounts.navMyTransactions" : "accounts.navTransactions")}
            </h1>
            {personal && (
                <RecordTabs
                    label={t("accounts.navMyTransactions")}
                    active={personal}
                    tabs={[
                        {
                            id: "transactions",
                            label: t("accounts.navTransactions"),
                            to: {
                                pathname: personalDirectory,
                                search: personal === "transactions" ? search : "",
                            },
                        },
                        {
                            id: "authorizations",
                            label: t("team.records.authorizations"),
                            to: {
                                pathname: `${personalDirectory}/authorizations`,
                                search: personal === "authorizations" ? search : "",
                            },
                        },
                    ]}
                />
            )}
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
            {personal === "authorizations" ? (
                <AuthorizationRecords
                    scope={{ accountId }}
                    useQuery={useMyAuthorizationsQuery}
                    empty={t("transactions.myAuthorizationsEmpty")}
                    showCard
                />
            ) : (
                <TransactionsTable
                    accountId={accountId}
                    walletId={walletId}
                    personal={!!personal}
                />
            )}
        </section>
    );
}
