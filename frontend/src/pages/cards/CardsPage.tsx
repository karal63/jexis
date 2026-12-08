import { ChevronRight, Plus } from "lucide-react";
import { useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { cardholderDetailsPath, cardholderName } from "@/features/cardholders/cardholderLabels";
import { useAccountCardholderQuery } from "@/features/cardholders/cardholdersApi";
import { cardsDirectory } from "@/features/cards/cardLabels";
import { CardsTable } from "@/features/cards/CardsTable";
import { CreateCardDialog } from "@/features/cards/CreateCardDialog";
import { useAccountWalletQuery } from "@/features/wallets/walletsApi";
import { useI18n } from "@/shared/i18n/useI18n";
import { Button } from "@/shared/ui/button";

export default function CardsPage() {
    const { accountId = "" } = useParams();
    const { t } = useI18n();
    const location = useLocation();
    const params = new URLSearchParams(location.search);
    const walletId = params.get("walletId") || undefined;
    const cardholderId = params.get("cardholderId") || undefined;
    const { currentData: wallet } = useAccountWalletQuery(
        { accountId, walletId: walletId ?? "" },
        { skip: !walletId },
    );
    const { currentData: cardholder } = useAccountCardholderQuery(
        { accountId, cardholderId: cardholderId ?? "" },
        { skip: !cardholderId },
    );
    const navigate = useNavigate();
    const [creating, setCreating] = useState(false);
    const detailsState = { directorySearch: location.search };

    return (
        <section className="space-y-5">
            <header className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="font-display text-2xl font-bold tracking-tight">
                    {t("accounts.navCards")}
                </h1>
                <Button size="small" onClick={() => setCreating(true)}>
                    <Plus size={16} aria-hidden="true" />
                    {t("cards.create")}
                </Button>
            </header>
            {(walletId || cardholderId) && (
                <nav
                    aria-label={t("cards.relatedRecords")}
                    className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm"
                >
                    {walletId &&
                        (wallet ? (
                            <Link
                                className="rounded-md bg-accent px-3 py-1.5 font-medium text-accent-foreground hover:underline"
                                to={`/app/accounts/${accountId}/wallets/${wallet.id}`}
                            >
                                {wallet.name}
                            </Link>
                        ) : (
                            <span className="text-muted-foreground">{t("team.wallet")}</span>
                        ))}
                    {walletId && cardholderId && (
                        <ChevronRight
                            size={14}
                            aria-hidden="true"
                            className="text-muted-foreground"
                        />
                    )}
                    {cardholderId &&
                        (cardholder ? (
                            <Link
                                className="rounded-md bg-accent px-3 py-1.5 font-medium text-accent-foreground hover:underline"
                                to={cardholderDetailsPath(accountId, cardholder.id, walletId)}
                            >
                                {cardholderName(cardholder.user)}
                            </Link>
                        ) : (
                            <span className="text-muted-foreground">{t("team.cardholder")}</span>
                        ))}
                    <Link
                        to={cardsDirectory(accountId)}
                        className="font-medium text-brand-leaf underline-offset-4 hover:underline"
                    >
                        {t("cards.showAll")}
                    </Link>
                </nav>
            )}
            <CardsTable accountId={accountId} walletId={walletId} cardholderId={cardholderId} />
            {creating && (
                <CreateCardDialog
                    key={accountId}
                    accountId={accountId}
                    onClose={() => setCreating(false)}
                    onCreated={(card) => navigate(card.id, { state: detailsState })}
                />
            )}
        </section>
    );
}
