import { Link, useLocation } from "react-router-dom";
import { useI18n } from "@/shared/i18n/useI18n";
import { useServerList, type ListColumn } from "@/shared/lib/useServerList";
import { ServerList } from "@/shared/ui/server-list";
import { cardsDirectory, cardStatusLabel, cardTypeLabel } from "./cardLabels";
import { CardThumbnail } from "./CardThumbnail";
import { CardStatusBadge } from "./CardStatusBadge";
import { CardRelationLink } from "./CardRelationLink";
import { cardStatuses, useAccountCardsQuery, type Card } from "./cardsApi";

export function CardsTable({
    accountId,
    walletId,
    cardholderId,
    fromCardholder,
    fromWallet,
}: {
    accountId: string;
    walletId?: string;
    cardholderId?: string;
    fromCardholder?: boolean;
    fromWallet?: boolean;
}) {
    const { t, locale } = useI18n();
    const { search, state: parentState } = useLocation();
    const detailsState = fromWallet
        ? { walletReturn: { walletId, search, state: parentState } }
        : fromCardholder
          ? { cardholderReturn: { search, state: parentState } }
          : { directorySearch: search };
    const dates = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });
    const columns: ListColumn<Card>[] = [
        {
            id: "last4",
            label: t("team.last4"),
            sortBy: "last4",
            render: (card) => (
                <Link
                    to={`${cardsDirectory(accountId)}/${card.id}`}
                    state={detailsState}
                    aria-label={t("cards.endingIn", { last4: card.last4 })}
                    className="font-semibold text-brand-leaf underline-offset-4 hover:underline focus-visible:outline-ring"
                >
                    {fromWallet && (
                        <CardThumbnail
                            status={card.status}
                            className="mr-3 h-7 w-11 align-middle @max-4xl/list:hidden"
                        />
                    )}
                    •••• {card.last4}
                </Link>
            ),
        },
        {
            id: "status",
            label: t("team.status"),
            sortBy: "status",
            render: (card) =>
                fromWallet ? (
                    <CardStatusBadge status={card.status} />
                ) : (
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
            render: (card) => (
                <CardRelationLink accountId={accountId} card={card} relation="cardholder" />
            ),
        },
        {
            id: "wallet",
            label: t("team.wallet"),
            sortBy: "wallet",
            render: (card) => (
                <CardRelationLink accountId={accountId} card={card} relation="wallet" />
            ),
        },
        {
            id: "createdAt",
            label: t("team.createdAt"),
            sortBy: "createdAt",
            render: (card) => dates.format(new Date(card.createdAt)),
        },
    ];
    const visibleColumns = columns.filter(
        ({ id }) => !(fromCardholder && id === "cardholder") && !(fromWallet && id === "wallet"),
    );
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
        columns: visibleColumns,
        filters,
        defaultSort: { sortBy: "createdAt", sortDirection: "desc" },
        paramPrefix: fromWallet ? "cards." : undefined,
    });
    const result = useAccountCardsQuery(
        { accountId, params: { ...state.query, walletId, cardholderId } },
        { refetchOnMountOrArgChange: true },
    );

    return (
        <ServerList
            label={t("accounts.navCards")}
            columns={visibleColumns}
            stackedOrder={
                fromWallet
                    ? ["last4", "status", "cardholder", "type", "createdAt", "brand"]
                    : undefined
            }
            filters={filters}
            state={state}
            result={result}
            searchPlaceholder={t(fromWallet ? "wallets.searchCards" : "cards.search")}
            empty={t("team.empty.cards")}
        />
    );
}
