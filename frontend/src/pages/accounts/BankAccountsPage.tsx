import { useParams } from "react-router-dom";
import { useAccountLinkedBankAccountsQuery } from "@/features/accounts/api/accountsApi";
import { valueLabel } from "@/features/records/recordFormat";
import { usePayoutBankAccountsQuery } from "@/features/wallets/walletsApi";
import { getApiError } from "@/shared/api/apiError";
import { useI18n } from "@/shared/i18n/useI18n";
import { Button } from "@/shared/ui/button";

type BankRow = { id: string; name: string; details: string; status?: string };

function BankList({
    heading,
    rows,
    loading,
    error,
    empty,
    retry,
}: {
    heading: string;
    rows: BankRow[];
    loading: boolean;
    error: unknown;
    empty: string;
    retry: () => void;
}) {
    const { t } = useI18n();
    return (
        <section className="space-y-3">
            <h2 className="font-display text-lg font-bold">{heading}</h2>
            {error ? (
                <div className="flex flex-wrap items-center gap-3">
                    <p role="alert" className="text-sm text-danger">
                        {getApiError(error, t).message}
                    </p>
                    <Button variant="secondary" size="small" onClick={retry}>
                        {t("accounts.retry")}
                    </Button>
                </div>
            ) : loading ? (
                <p role="status" className="text-sm text-muted-foreground">
                    {t("route.loading")}
                </p>
            ) : rows.length ? (
                <ul
                    aria-label={heading}
                    className="divide-y divide-border rounded-xl border border-border bg-card"
                >
                    {rows.map((bank) => (
                        <li
                            key={bank.id}
                            className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
                        >
                            <div className="min-w-0">
                                <p className="break-words text-sm font-semibold">{bank.name}</p>
                                {bank.details && (
                                    <p className="break-words text-sm text-muted-foreground">
                                        {bank.details}
                                    </p>
                                )}
                            </div>
                            {bank.status && (
                                <span className="rounded-md bg-accent px-2 py-1 text-xs font-medium text-accent-foreground">
                                    {bank.status}
                                </span>
                            )}
                        </li>
                    ))}
                </ul>
            ) : (
                <p className="text-sm text-muted-foreground">{empty}</p>
            )}
        </section>
    );
}

export default function BankAccountsPage() {
    const { accountId = "" } = useParams();
    const { t } = useI18n();
    const options = { refetchOnMountOrArgChange: true, refetchOnFocus: true };
    const linked = useAccountLinkedBankAccountsQuery(accountId, options);
    const payout = usePayoutBankAccountsQuery(accountId, options);
    const bankName = t("bankAccounts.bank");

    return (
        <section className="space-y-6">
            <header className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="font-display text-2xl font-bold tracking-tight">
                    {t("accounts.navBankAccounts")}
                </h1>
                <Button to={`/app/accounts/${accountId}/settings`} variant="secondary" size="small">
                    {t("bankAccounts.manage")}
                </Button>
            </header>
            <BankList
                heading={t("bankAccounts.linked")}
                rows={(linked.currentData ?? []).map((bank) => ({
                    id: bank.id,
                    name: bank.institutionName || bankName,
                    details: [bank.displayName, bank.last4 && `•••• ${bank.last4}`]
                        .filter(Boolean)
                        .join(" "),
                    status: bank.status ? valueLabel(t, bank.status) : undefined,
                }))}
                loading={linked.isLoading}
                error={linked.error}
                empty={t("bankAccounts.linkedEmpty")}
                retry={() => void linked.refetch()}
            />
            <BankList
                heading={t("bankAccounts.payout")}
                rows={(payout.currentData ?? []).map((bank) => ({
                    id: bank.id,
                    name: bank.bankName || bankName,
                    details: [bank.last4 && `•••• ${bank.last4}`, bank.currency?.toUpperCase()]
                        .filter(Boolean)
                        .join(" · "),
                    status: bank.isDefault ? t("bankAccounts.defaultPayout") : undefined,
                }))}
                loading={payout.isLoading}
                error={payout.error}
                empty={t("bankAccounts.payoutEmpty")}
                retry={() => void payout.refetch()}
            />
        </section>
    );
}
