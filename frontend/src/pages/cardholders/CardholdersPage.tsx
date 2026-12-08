import { Plus } from "lucide-react";
import { Link, useLocation, useParams } from "react-router-dom";
import { useAccountPermissions } from "@/features/accounts";
import { cardholdersDirectory } from "@/features/cardholders/cardholderLabels";
import { CardholdersTable } from "@/features/cardholders/CardholdersTable";
import { useAccountWalletQuery } from "@/features/wallets/walletsApi";
import { useI18n } from "@/shared/i18n/useI18n";
import { Button } from "@/shared/ui/button";

export default function CardholdersPage() {
    const { accountId = "" } = useParams();
    const { t } = useI18n();
    const location = useLocation();
    const { can } = useAccountPermissions(accountId);
    const walletId = new URLSearchParams(location.search).get("walletId") || undefined;
    const { currentData: wallet } = useAccountWalletQuery(
        { accountId, walletId: walletId ?? "" },
        { skip: !walletId || !can("account.wallets.view") },
    );
    const directoryState = { directorySearch: location.search };

    return (
        <section className="space-y-5">
            <header className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="font-display text-2xl font-bold tracking-tight">
                    {t("cardholders.title")}
                </h1>
                <Button size="small" to="new" state={directoryState}>
                    <Plus size={16} aria-hidden="true" />
                    {t("cardholders.action.create")}
                </Button>
            </header>
            {walletId && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
                    {wallet ? (
                        <Link
                            to={`/app/accounts/${accountId}/wallets/${wallet.id}`}
                            className="rounded-md bg-accent px-3 py-1.5 text-accent-foreground hover:underline"
                        >
                            {t("cardholders.walletScope", { wallet: wallet.name })}
                        </Link>
                    ) : (
                        <span className="text-muted-foreground">{t("team.wallet")}</span>
                    )}
                    <Link
                        to={cardholdersDirectory(accountId)}
                        className="font-medium text-brand-leaf underline-offset-4 hover:underline"
                    >
                        {t("cardholders.showAll")}
                    </Link>
                </div>
            )}
            <CardholdersTable accountId={accountId} walletId={walletId} />
        </section>
    );
}
