import { Eye } from "lucide-react";
import { useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { useAppSelector } from "@/app/hooks";
import { useAccountPermissions } from "@/features/accounts";
import { cardsDirectory, cardStatusLabel } from "@/features/cards/cardLabels";
import { CardSecretsDialog } from "@/features/cards/CardSecretsDialog";
import { useMyCardsQuery, type Card } from "@/features/cards/cardsApi";
import { useI18n } from "@/shared/i18n/useI18n";
import { useServerList, type ListColumn } from "@/shared/lib/useServerList";
import { Button } from "@/shared/ui/button";
import { ServerList } from "@/shared/ui/server-list";

export default function MyCardsPage() {
    const { accountId = "" } = useParams();
    const { t } = useI18n();
    const { search } = useLocation();
    const { can } = useAccountPermissions(accountId);
    const canManageCards = can("account.cards.manage");
    const userId = useAppSelector((state) => state.session.user?.id);
    const [selectedId, setSelectedId] = useState<string>();
    const title = t("accounts.navMyCards");
    const columns: ListColumn<Card>[] = [
        {
            id: "last4",
            label: t("team.last4"),
            sortBy: "last4",
            render: (card) =>
                canManageCards ? (
                    <Link
                        to={`${cardsDirectory(accountId)}/${card.id}`}
                        state={{ fromMyCards: true, directorySearch: search }}
                        aria-label={t("cards.endingIn", { last4: card.last4 })}
                        className="font-semibold text-brand-leaf underline-offset-4 hover:underline focus-visible:outline-ring"
                    >
                        •••• {card.last4}
                    </Link>
                ) : (
                    <span className="font-semibold">•••• {card.last4}</span>
                ),
        },
        {
            id: "status",
            label: t("team.status"),
            sortBy: "status",
            render: (card) => (
                <span className="inline-flex rounded-md bg-accent px-2 py-1 text-xs font-medium text-accent-foreground">
                    {cardStatusLabel(t, card.status)}
                </span>
            ),
        },
        {
            id: "actions",
            label: t("team.actions"),
            render: (card) =>
                card.user.id === userId && (
                    <Button
                        size="small"
                        variant="secondary"
                        className="whitespace-nowrap"
                        aria-label={t("cards.revealEndingIn", { last4: card.last4 })}
                        onClick={() => setSelectedId(card.id)}
                    >
                        <Eye size={16} aria-hidden="true" />
                        {t("cards.reveal")}
                    </Button>
                ),
        },
    ];
    const state = useServerList({
        columns,
        defaultSort: { sortBy: "createdAt", sortDirection: "desc" },
    });
    const result = useMyCardsQuery(
        { accountId, params: state.query },
        { refetchOnMountOrArgChange: true },
    );
    const selectedCard = result.error
        ? undefined
        : result.currentData?.items.find(
              (card) => card.id === selectedId && card.user.id === userId,
          );

    return (
        <section className="space-y-5">
            <h1 className="font-display text-2xl font-bold tracking-tight">{title}</h1>
            <ServerList
                label={title}
                columns={columns}
                state={state}
                result={result}
                searchPlaceholder={t("cards.search")}
                empty={t("cards.myCardsEmpty")}
            />
            {selectedCard && (
                <CardSecretsDialog
                    key={selectedCard.id}
                    card={selectedCard}
                    onClose={() => setSelectedId(undefined)}
                />
            )}
        </section>
    );
}
