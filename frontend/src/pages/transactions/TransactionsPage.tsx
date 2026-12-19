import { useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { useAccountPermissions } from "@/features/accounts";
import type { Authorization } from "@/features/members/membersApi";
import { FreezeAuthorizationDialog } from "@/features/transactions/FreezeAuthorizationDialog";
import { AuthorizationRecords } from "@/features/records/FinancialRecords";
import {
    myTransactionsDirectory,
    transactionsDirectory,
} from "@/features/transactions/transactionLabels";
import { TransactionsTable } from "@/features/transactions/TransactionsTable";
import {
    useAccountAuthorizationsQuery,
    useMyAuthorizationsQuery,
} from "@/features/transactions/transactionsApi";
import { useAccountWalletQuery } from "@/features/wallets/walletsApi";
import { useI18n } from "@/shared/i18n/useI18n";
import { Button } from "@/shared/ui/button";
import { RecordTabs } from "@/shared/ui/record-tabs";

export default function TransactionsPage({
    personal = false,
    tab = "transactions",
}: {
    personal?: boolean;
    tab?: "transactions" | "authorizations";
}) {
    const { accountId = "" } = useParams();
    const { search } = useLocation();
    const [freeze, setFreeze] = useState<Authorization>();
    const walletId =
        !personal && tab === "transactions"
            ? new URLSearchParams(search).get("walletId") || undefined
            : undefined;
    const { t } = useI18n();
    const { can } = useAccountPermissions(accountId);
    const directory = personal
        ? myTransactionsDirectory(accountId)
        : transactionsDirectory(accountId);
    const title = t(personal ? "accounts.navMyTransactions" : "accounts.navTransactions");
    const { currentData: wallet } = useAccountWalletQuery(
        { accountId, walletId: walletId ?? "" },
        { skip: !walletId },
    );

    return (
        <section className="space-y-5">
            <h1 className="font-display text-2xl font-bold tracking-tight">{title}</h1>
            {(personal || can("account.authorizations.view")) && (
                <RecordTabs
                    label={title}
                    active={tab}
                    tabs={[
                        {
                            id: "transactions",
                            label: t("accounts.navTransactions"),
                            to: {
                                pathname: directory,
                                search: tab === "transactions" ? search : "",
                            },
                        },
                        {
                            id: "authorizations",
                            label: t("team.records.authorizations"),
                            to: {
                                pathname: `${directory}/authorizations`,
                                search: tab === "authorizations" ? search : "",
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
            {tab === "authorizations" ? (
                <AuthorizationRecords
                    key={directory}
                    scope={{ accountId }}
                    useQuery={personal ? useMyAuthorizationsQuery : useAccountAuthorizationsQuery}
                    details={{
                        directory: `${directory}/authorizations`,
                        state: { directorySearch: search },
                    }}
                    empty={t(
                        personal
                            ? "transactions.myAuthorizationsEmpty"
                            : "transactions.authorizationsEmpty",
                    )}
                    showCard
                    showAccountDetails={!personal}
                    action={
                        personal
                            ? (row) =>
                                  row.canFreezeCard && (
                                      <Button
                                          size="small"
                                          variant="secondary"
                                          onClick={() => setFreeze(row)}
                                      >
                                          {t("disputes.freeze")}
                                      </Button>
                                  )
                            : undefined
                    }
                />
            ) : (
                <TransactionsTable accountId={accountId} walletId={walletId} personal={personal} />
            )}
            {freeze && (
                <FreezeAuthorizationDialog
                    accountId={accountId}
                    authorization={freeze}
                    onClose={() => setFreeze(undefined)}
                />
            )}
        </section>
    );
}
