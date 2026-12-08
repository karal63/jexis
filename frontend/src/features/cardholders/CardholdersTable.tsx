import { Link, useLocation } from "react-router-dom";
import { useI18n } from "@/shared/i18n/useI18n";
import { useServerList, type ListColumn } from "@/shared/lib/useServerList";
import { ServerList } from "@/shared/ui/server-list";
import { cardholderDetailsPath, cardholderName, cardholderStatusLabel } from "./cardholderLabels";
import { cardholderStatuses, useAccountCardholdersQuery, type Cardholder } from "./cardholdersApi";

export function CardholdersTable({
    accountId,
    walletId,
    fromWallet,
}: {
    accountId: string;
    walletId?: string;
    fromWallet?: boolean;
}) {
    const { t, locale } = useI18n();
    const location = useLocation();
    const detailsState = fromWallet
        ? { walletReturn: { search: location.search, state: location.state } }
        : { directorySearch: location.search };
    const dates = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });
    const columns: ListColumn<Cardholder>[] = [
        {
            id: "member",
            label: t("team.cardholder"),
            sortBy: "member",
            render: (cardholder) => (
                <Link
                    to={cardholderDetailsPath(accountId, cardholder.id, walletId)}
                    state={detailsState}
                    className="font-semibold text-brand-leaf underline-offset-4 hover:underline focus-visible:outline-ring"
                >
                    {cardholderName(cardholder.user)}
                </Link>
            ),
        },
        { id: "email", label: t("common.email"), render: (cardholder) => cardholder.user.email },
        {
            id: "status",
            label: t("team.status"),
            sortBy: "status",
            render: (cardholder) => (
                <span className="inline-flex rounded-md bg-accent px-2 py-1 text-xs font-medium text-accent-foreground">
                    {cardholderStatusLabel(t, cardholder.status)}
                </span>
            ),
        },
        {
            id: "country",
            label: t("cardholders.address.country"),
            sortBy: "billingCountry",
            render: (cardholder) => cardholder.billingCountry,
        },
        {
            id: "createdAt",
            label: t("team.createdAt"),
            sortBy: "createdAt",
            render: (cardholder) => dates.format(new Date(cardholder.createdAt)),
        },
    ];
    const filters = [
        {
            name: "status",
            label: t("team.status"),
            options: cardholderStatuses.map((value) => ({
                value,
                label: cardholderStatusLabel(t, value),
            })),
        },
    ];
    const state = useServerList({
        columns,
        filters,
        defaultSort: { sortBy: "member", sortDirection: "asc" },
    });
    const result = useAccountCardholdersQuery(
        { accountId, params: { ...state.query, walletId } },
        { refetchOnMountOrArgChange: true },
    );

    return (
        <ServerList
            label={t("cardholders.title")}
            columns={columns}
            filters={filters}
            state={state}
            result={result}
            searchPlaceholder={t("cardholders.search")}
            empty={t("cardholders.empty")}
        />
    );
}
