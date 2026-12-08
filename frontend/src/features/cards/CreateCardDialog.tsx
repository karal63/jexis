import { useEffect, useState } from "react";
import { cardholderName } from "@/features/cardholders/cardholderLabels";
import { useAccountCardholdersQuery, type Cardholder } from "@/features/cardholders/cardholdersApi";
import { useAccountWalletsQuery, type Wallet } from "@/features/wallets/walletsApi";
import { getApiError } from "@/shared/api/apiError";
import { useI18n } from "@/shared/i18n/useI18n";
import type { ListPage, ListQuery } from "@/shared/lib/useServerList";
import { useNotify } from "@/shared/lib/notifications";
import { Button } from "@/shared/ui/button";
import { Dialog } from "@/shared/ui/dialog";
import { listFieldClass } from "@/shared/ui/server-list";
import { useCreateCardMutation, type Card, type CardOption } from "./cardsApi";

function CardResourceSelect<Row>({
    accountId,
    name,
    label,
    searchPlaceholder,
    disabled,
    selected,
    onSelect,
    useQuery,
    toOption,
    sortBy = "name",
    filters,
}: {
    accountId: string;
    name: string;
    label: string;
    searchPlaceholder: string;
    disabled: boolean;
    selected: CardOption | undefined;
    onSelect: (option: CardOption) => void;
    useQuery: (args: { accountId: string; params: ListQuery }) => {
        currentData?: ListPage<Row>;
        isFetching: boolean;
        error?: unknown;
        refetch: () => unknown;
    };
    toOption: (row: Row) => CardOption;
    sortBy?: string;
    filters?: Record<string, string>;
}) {
    const { t } = useI18n();
    const [text, setText] = useState("");
    const [query, setQuery] = useState({ search: "", page: 1 });
    useEffect(() => {
        const search = text.trim();
        if (search === query.search) return;
        const timer = window.setTimeout(() => setQuery({ search, page: 1 }), 300);
        return () => window.clearTimeout(timer);
    }, [text, query.search]);

    const { currentData, isFetching, error, refetch } = useQuery({
        accountId,
        params: {
            ...filters,
            ...query,
            search: query.search || undefined,
            pageSize: 20,
            sortBy,
            sortDirection: "asc",
        },
    });
    const loading = isFetching || text.trim() !== query.search;
    const options = loading ? [] : (currentData?.items.map(toOption) ?? []);
    const selectOptions =
        selected && !options.some((option) => option.id === selected.id)
            ? [selected, ...options]
            : options;
    const pagingDisabled = disabled || loading;

    return (
        <fieldset className="min-w-0 space-y-2" disabled={disabled}>
            <legend className="text-sm font-medium">{label}</legend>
            <input
                type="search"
                className={listFieldClass}
                aria-label={t("cards.searchOptions", { label })}
                placeholder={searchPlaceholder}
                value={text}
                onChange={(event) => setText(event.target.value)}
                onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.nativeEvent.isComposing)
                        event.preventDefault();
                }}
            />
            {selectOptions.length > 0 && (
                <div className="max-h-36 divide-y divide-border overflow-y-auto rounded-md border border-border">
                    {selectOptions.map((option) => (
                        <label
                            key={option.id}
                            className="flex cursor-pointer items-center gap-2 px-3 py-2 text-sm hover:bg-muted"
                        >
                            <input
                                type="radio"
                                name={name}
                                value={option.id}
                                checked={selected?.id === option.id}
                                onChange={() => onSelect(option)}
                                className="shrink-0 accent-brand-leaf"
                            />
                            <span className="wrap-anywhere">{option.name}</span>
                        </label>
                    ))}
                </div>
            )}
            {loading && (
                <p role="status" className="text-xs text-muted-foreground">
                    {t("route.loading")}
                </p>
            )}
            {!loading && error != null && (
                <div className="flex items-center justify-between gap-2">
                    <p role="alert" className="text-xs text-danger">
                        {getApiError(error, t).message}
                    </p>
                    <Button size="small" variant="secondary" onClick={() => refetch()}>
                        {t("accounts.retry")}
                    </Button>
                </div>
            )}
            {!loading && currentData && !currentData.totalItems && (
                <p role="status" className="text-xs text-muted-foreground">
                    {t("cards.noOptions")}
                </p>
            )}
            {currentData && currentData.totalPages > 1 && (
                <div className="flex items-center justify-end gap-2">
                    <Button
                        size="small"
                        variant="secondary"
                        disabled={pagingDisabled || query.page <= 1}
                        onClick={() => setQuery({ ...query, page: query.page - 1 })}
                    >
                        {t("accounts.previous")}
                    </Button>
                    <Button
                        size="small"
                        variant="secondary"
                        disabled={pagingDisabled || query.page >= currentData.totalPages}
                        onClick={() => setQuery({ ...query, page: query.page + 1 })}
                    >
                        {t("accounts.next")}
                    </Button>
                </div>
            )}
        </fieldset>
    );
}

export function CreateCardDialog({
    accountId,
    onClose,
    onCreated,
}: {
    accountId: string;
    onClose: () => void;
    onCreated: (card: Card) => void;
}) {
    const { t } = useI18n();
    const notify = useNotify();
    const [createCard, { isLoading, error }] = useCreateCardMutation();
    const [cardholder, setCardholder] = useState<CardOption>();
    const [wallet, setWallet] = useState<CardOption>();

    async function submit() {
        if (isLoading || !wallet || !cardholder) return;
        try {
            const card = await createCard({
                accountId,
                walletId: wallet.id,
                cardHolderId: cardholder.id,
            }).unwrap();
            notify({ tone: "success", message: t("cards.created") });
            onCreated(card);
        } catch {
            // The mutation error is rendered in the dialog.
        }
    }

    return (
        <Dialog
            title={t("cards.create")}
            description={t("cards.createDescription")}
            onClose={() => {
                if (!isLoading) onClose();
            }}
        >
            <form
                className="mt-4 space-y-4"
                onSubmit={(event) => {
                    event.preventDefault();
                    void submit();
                }}
            >
                <div className="max-h-[50dvh] space-y-4 overflow-y-auto p-1">
                    <CardResourceSelect<Cardholder>
                        accountId={accountId}
                        name="cardHolderId"
                        label={t("team.cardholder")}
                        searchPlaceholder={t("cards.searchCardholders")}
                        disabled={isLoading}
                        selected={cardholder}
                        onSelect={setCardholder}
                        useQuery={useAccountCardholdersQuery}
                        toOption={({ id, user }) => {
                            const name = cardholderName(user);
                            return {
                                id,
                                name: name === user.email ? name : `${name} (${user.email})`,
                            };
                        }}
                        sortBy="member"
                        filters={{ status: "active" }}
                    />
                    <CardResourceSelect<Wallet>
                        accountId={accountId}
                        name="walletId"
                        label={t("team.wallet")}
                        searchPlaceholder={t("cards.searchWallets")}
                        disabled={isLoading}
                        selected={wallet}
                        onSelect={setWallet}
                        useQuery={useAccountWalletsQuery}
                        toOption={(option) => option}
                    />
                </div>
                {error && (
                    <p role="alert" className="text-sm text-danger">
                        {getApiError(error, t).message}
                    </p>
                )}
                <div className="flex flex-wrap justify-end gap-2">
                    <Button variant="secondary" disabled={isLoading} onClick={onClose}>
                        {t("team.cancel")}
                    </Button>
                    <Button type="submit" disabled={isLoading || !cardholder || !wallet}>
                        {isLoading ? t("common.wait") : t("cards.create")}
                    </Button>
                </div>
            </form>
        </Dialog>
    );
}
