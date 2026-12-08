import { Plus } from "lucide-react";
import { useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { cardStatuses, useAccountCardsQuery, type Card } from "@/features/cards/cardsApi";
import { cardStatusLabel, cardTypeLabel } from "@/features/cards/cardLabels";
import { CreateCardDialog } from "@/features/cards/CreateCardDialog";
import { useI18n } from "@/shared/i18n/useI18n";
import { useServerList, type ListColumn } from "@/shared/lib/useServerList";
import { Button } from "@/shared/ui/button";
import { ServerList } from "@/shared/ui/server-list";

export default function CardsPage() {
    const { accountId = "" } = useParams();
    const { t, locale } = useI18n();
    const location = useLocation();
    const navigate = useNavigate();
    const [creating, setCreating] = useState(false);
    const dates = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });
    const detailsState = { directorySearch: location.search };
    const columns: ListColumn<Card>[] = [
        {
            id: "last4",
            label: t("team.last4"),
            sortBy: "last4",
            render: (card) => (
                <Link
                    to={card.id}
                    state={detailsState}
                    aria-label={t("cards.endingIn", { last4: card.last4 })}
                    className="font-semibold text-brand-leaf underline-offset-4 hover:underline focus-visible:outline-ring"
                >
                    •••• {card.last4}
                </Link>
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
        { id: "brand", label: t("team.brand"), sortBy: "brand", render: (card) => card.brand },
        {
            id: "type",
            label: t("team.type"),
            sortBy: "type",
            render: (card) => cardTypeLabel(t, card.type),
        },
        {
            id: "cardholder",
            label: t("team.cardholder"),
            sortBy: "cardholder",
            render: (card) => card.cardHolder.name,
        },
        {
            id: "wallet",
            label: t("team.wallet"),
            sortBy: "wallet",
            render: (card) => card.treasuryAccount.name,
        },
        {
            id: "createdAt",
            label: t("team.createdAt"),
            sortBy: "createdAt",
            render: (card) => dates.format(new Date(card.createdAt)),
        },
    ];
    const filters = [
        {
            name: "status",
            label: t("team.status"),
            options: cardStatuses.map((value) => ({ value, label: cardStatusLabel(t, value) })),
        },
        { name: "brand", label: t("team.brand") },
        {
            name: "type",
            label: t("team.type"),
            options: ["virtual", "physical"].map((value) => ({
                value,
                label: cardTypeLabel(t, value),
            })),
        },
    ];
    const state = useServerList({
        columns,
        filters,
        defaultSort: { sortBy: "createdAt", sortDirection: "desc" },
    });
    const result = useAccountCardsQuery(
        { accountId, params: state.query },
        { refetchOnMountOrArgChange: true },
    );

    return (
        <section className="space-y-5">
            <header className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="font-display text-2xl font-bold tracking-tight">
                    {t("accounts.navCards")}
                </h1>
                <Button onClick={() => setCreating(true)}>
                    <Plus size={16} aria-hidden="true" />
                    {t("cards.create")}
                </Button>
            </header>
            <ServerList
                label={t("accounts.navCards")}
                columns={columns}
                filters={filters}
                state={state}
                result={result}
                searchPlaceholder={t("cards.search")}
                empty={t("team.empty.cards")}
            />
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
