import { ServerList } from "@/shared/ui/server-list";
import type { ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import type { TranslationKey, Translator } from "@/shared/i18n/en";
import { useI18n } from "@/shared/i18n/useI18n";
import {
    useServerList,
    type ListColumn,
    type ListPage,
    type ListQuery,
} from "@/shared/lib/useServerList";
import { cn } from "@/shared/lib/utils";
import {
    useMemberAuthorizationsQuery,
    useMemberCardsQuery,
    useMemberDisputesQuery,
    useMemberTransactionsQuery,
    type Authorization,
    type Dispute,
    type MemberKey,
    type Transaction,
} from "@/features/members/membersApi";
import { useAccountPermissions } from "@/features/accounts";
import { cardsDirectory } from "@/features/cards/cardLabels";
import { CardRelationLink } from "@/features/cards/CardRelationLink";
import { CardStatusBadge } from "@/features/cards/CardStatusBadge";
import { CardThumbnail } from "@/features/cards/CardThumbnail";
import { TransactionStatusBadge } from "@/features/transactions/TransactionReceipt";
import type { Card } from "@/features/cards/cardsApi";
import {
    transactionFilters,
    transactionsDirectory,
    transactionTitle,
} from "@/features/transactions/transactionLabels";
import { emptyValue, filterOptions, useRecordFormat } from "./recordFormat";

const cardStatuses = ["active", "inactive", "canceled"];
const authorizationStatuses = ["PENDING", "CLOSED", "REVERSED"];
const disputeStatuses = [
    "NEEDS_RESPONSE",
    "WARNING_NEEDS_RESPONSE",
    "UNDER_REVIEW",
    "WON",
    "LOST",
    "EXPIRED",
];
const disputeReasons = [
    "canceled",
    "duplicate",
    "fraudulent",
    "merchandise_not_as_described",
    "no_valid_authorization",
    "not_received",
    "other",
    "service_not_as_described",
];

type Resource = "cards" | "transactions" | "authorizations" | "disputes";

type RecordsQuery<Row, Scope> = (args: Scope & { params: ListQuery }) => {
    currentData?: ListPage<Row>;
    isFetching: boolean;
    error?: unknown;
    refetch: () => unknown;
};

function column<Row>(
    t: Translator,
    id: string,
    key: TranslationKey,
    render: (row: Row) => ReactNode,
    sortable = true,
): ListColumn<Row> {
    return {
        id,
        label: t(key),
        ...(sortable ? { sortBy: id } : {}),
        render: (row) => render(row) ?? emptyValue,
    };
}

const recordLink =
    "font-semibold text-brand-leaf underline-offset-4 hover:underline focus-visible:outline-ring";

function Cards({ member, state }: { member: MemberKey; state: unknown }) {
    const { accountId } = member;
    const { can } = useAccountPermissions(accountId);
    const { t, date, value } = useRecordFormat();
    const columns = [
        column<Card>(t, "last4", "team.last4", (row) => {
            if (!row.last4) return emptyValue;
            const label = (
                <>
                    <CardThumbnail
                        status={row.status}
                        className="mr-3 h-7 w-11 align-middle @max-4xl/list:hidden"
                    />
                    •••• {row.last4}
                </>
            );
            return can("account.cards.manage") ? (
                <Link
                    to={`${cardsDirectory(accountId)}/${row.id}`}
                    state={state}
                    aria-label={t("cards.endingIn", { last4: row.last4 })}
                    className={recordLink}
                >
                    {label}
                </Link>
            ) : (
                label
            );
        }),
        column<Card>(t, "status", "team.status", (row) => <CardStatusBadge status={row.status} />),
        column<Card>(t, "brand", "team.brand", (row) => row.brand),
        column<Card>(t, "type", "team.type", (row) => value(row.type)),
        column<Card>(t, "cardholder", "team.cardholder", (row) =>
            row.cardHolder?.id && can("account.cardholders.manage") ? (
                <CardRelationLink
                    accountId={accountId}
                    card={row}
                    relation="cardholder"
                    state={state}
                />
            ) : (
                row.cardHolder?.name
            ),
        ),
        column<Card>(t, "wallet", "team.wallet", (row) =>
            row.treasuryAccount?.id && can("account.wallets.view") ? (
                <CardRelationLink
                    accountId={accountId}
                    card={row}
                    relation="wallet"
                    state={state}
                />
            ) : (
                row.treasuryAccount?.name
            ),
        ),
        column<Card>(t, "createdAt", "team.createdAt", (row) => date(row.createdAt)),
    ];
    const filters = [
        { name: "status", label: t("team.status"), options: filterOptions(t, cardStatuses) },
        { name: "brand", label: t("team.brand") },
        { name: "type", label: t("team.type"), options: filterOptions(t, ["virtual", "physical"]) },
    ];
    return (
        <Records
            resource="cards"
            stackedOrder={["last4", "status", "cardholder", "type", "wallet", "brand", "createdAt"]}
            scope={member}
            columns={columns}
            filters={filters}
            useQuery={useMemberCardsQuery}
        />
    );
}

type RecordDetails = { directory: string; state: unknown };

function activityNameColumn<Row extends Transaction | Authorization>(
    t: Translator,
    details: RecordDetails | undefined,
    label: TranslationKey,
    name: (row: Row) => string,
) {
    return column<Row>(t, "merchantname", details ? label : "team.merchant", (row) =>
        details ? (
            <Link
                to={`${details.directory}/${row.id}`}
                state={details.state}
                className={recordLink}
            >
                {name(row)}
            </Link>
        ) : (
            row.merchantName
        ),
    );
}

export function TransactionRecords<Scope>({
    scope,
    useQuery,
    details,
    stackedOrder,
}: {
    scope: Scope;
    useQuery: RecordsQuery<Transaction, Scope>;
    details?: RecordDetails;
    stackedOrder?: string[];
}) {
    const { t, date, value, amount } = useRecordFormat();
    const columns = [
        activityNameColumn<Transaction>(t, details, "transactions.transaction", (row) =>
            transactionTitle(t, row),
        ),
        column<Transaction>(t, "amount", "team.amount", amount),
        column<Transaction>(t, "status", "team.status", (row) =>
            stackedOrder ? <TransactionStatusBadge status={row.status} /> : value(row.status),
        ),
        column<Transaction>(t, "type", "team.type", (row) => value(row.type)),
        column<Transaction>(t, "direction", "team.direction", (row) => value(row.direction)),
        column<Transaction>(t, "bankname", "team.bank", (row) =>
            stackedOrder && !row.bankName ? (
                <span className="@max-3xl/list:hidden">{emptyValue}</span>
            ) : (
                row.bankName
            ),
        ),
        column<Transaction>(t, "createdAt", "team.createdAt", (row) => date(row.createdAt)),
    ];
    return (
        <Records
            resource="transactions"
            scope={scope}
            stackedOrder={stackedOrder}
            columns={columns}
            filters={transactionFilters(t)}
            useQuery={useQuery}
        />
    );
}

export function AuthorizationRecords<Scope>({
    scope,
    useQuery,
    details,
    stackedOrder,
    empty,
    showCard,
    showAccountDetails,
    action,
}: {
    scope: Scope;
    useQuery: RecordsQuery<Authorization, Scope>;
    details?: RecordDetails;
    stackedOrder?: string[];
    empty?: string;
    showCard?: boolean;
    showAccountDetails?: boolean;
    action?: (row: Authorization) => ReactNode;
}) {
    const { t, date, value, amount } = useRecordFormat();
    const columns = [
        activityNameColumn<Authorization>(
            t,
            details,
            "team.value.card_authorization",
            (row) => row.merchantName?.trim() || t("team.value.card_authorization"),
        ),
        ...(showAccountDetails
            ? [
                  column<Authorization>(
                      t,
                      "cardholder",
                      "team.cardholder",
                      (row) => row.cardholderName,
                      false,
                  ),
              ]
            : []),
        ...(showCard
            ? [
                  column<Authorization>(
                      t,
                      "card",
                      "team.last4",
                      (row) => row.cardLast4 && `•••• ${row.cardLast4}`,
                      false,
                  ),
              ]
            : []),
        column<Authorization>(t, "amount", "team.amount", amount),
        column<Authorization>(t, "status", "team.status", (row) => value(row.status)),
        column<Authorization>(
            t,
            "approved",
            "team.approval",
            ({ approved }) =>
                approved == null ? (
                    emptyValue
                ) : (
                    <span
                        className={cn(
                            "inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap",
                            approved
                                ? "bg-brand-leaf/12 text-brand-leaf"
                                : "bg-danger-bg text-danger",
                        )}
                    >
                        {value(String(approved))}
                    </span>
                ),
            false,
        ),
        column<Authorization>(t, "merchantcategory", "team.category", (row) =>
            stackedOrder ? row.merchantCategory?.replaceAll("_", " ") : row.merchantCategory,
        ),
        column<Authorization>(t, "merchantcountry", "team.country", (row) => row.merchantCountry),
        column<Authorization>(t, "createdAt", "team.createdAt", (row) => date(row.createdAt)),
        ...(action ? [column<Authorization>(t, "action", "common.actions", action, false)] : []),
    ];
    const filters = [
        {
            name: "status",
            label: t("team.status"),
            options: filterOptions(t, authorizationStatuses),
        },
        {
            name: "approved",
            label: t("team.approval"),
            options: filterOptions(t, ["true", "false"]),
        },
    ];
    return (
        <Records
            resource="authorizations"
            scope={scope}
            stackedOrder={stackedOrder}
            columns={columns}
            filters={filters}
            useQuery={useQuery}
            empty={empty}
        />
    );
}

export function DisputeRecords<Scope extends { accountId: string }>({
    scope,
    useQuery,
    details,
    stackedOrder,
}: {
    scope: Scope;
    useQuery: RecordsQuery<Dispute, Scope>;
    details?: RecordDetails;
    stackedOrder?: string[];
}) {
    const { t, date, value, amount } = useRecordFormat();
    const columns = [
        column<Dispute>(t, "reason", "team.reason", (row) =>
            details && row.transaction?.id ? (
                <Link
                    to={`${details.directory}/${row.transaction.id}`}
                    state={details.state}
                    className={recordLink}
                >
                    {row.reason ? value(row.reason) : t("disputes.heading")}
                </Link>
            ) : (
                value(row.reason)
            ),
        ),
        column<Dispute>(t, "amount", "team.amount", amount),
        column<Dispute>(t, "currency", "team.currency", (row) => row.currency?.toUpperCase()),
        column<Dispute>(t, "status", "team.status", (row) => value(row.status)),
        column<Dispute>(t, "wallet", "team.wallet", (row) =>
            details && row.wallet?.id && !row.transaction?.cardId?.walletDeleted ? (
                <Link
                    to={`/app/accounts/${scope.accountId}/wallets/${row.wallet.id}`}
                    state={details.state}
                    className={recordLink}
                >
                    {row.wallet.name}
                </Link>
            ) : (
                row.wallet?.name
            ),
        ),
        column<Dispute>(t, "createdAt", "team.createdAt", (row) => date(row.createdAt)),
        column<Dispute>(t, "resolvedat", "team.resolvedAt", (row) =>
            stackedOrder ? (
                <span className={row.resolvedAt ? undefined : "@max-3xl/list:hidden"}>
                    <span aria-hidden="true" className="@3xl/list:hidden">
                        {t("team.resolvedAt")}{" "}
                    </span>
                    {date(row.resolvedAt)}
                </span>
            ) : (
                date(row.resolvedAt)
            ),
        ),
    ];
    const filters = [
        { name: "status", label: t("team.status"), options: filterOptions(t, disputeStatuses) },
        { name: "reason", label: t("team.reason"), options: filterOptions(t, disputeReasons) },
    ];
    return (
        <Records
            resource="disputes"
            scope={scope}
            stackedOrder={stackedOrder}
            columns={columns}
            filters={filters}
            useQuery={useQuery}
        />
    );
}

function Records<Row extends { id: string }, Scope>({
    resource,
    scope,
    columns,
    stackedOrder,
    filters,
    useQuery,
    empty,
}: {
    resource: Resource;
    scope: Scope;
    columns: ListColumn<Row>[];
    stackedOrder?: string[];
    filters: NonNullable<Parameters<typeof useServerList<Row>>[0]["filters"]>;
    useQuery: RecordsQuery<Row, Scope>;
    empty?: string;
}) {
    const { t } = useI18n();
    const state = useServerList({
        columns,
        filters,
        defaultSort: { sortBy: "createdAt", sortDirection: "desc" },
    });
    const result = useQuery({ ...scope, params: state.query });

    return (
        <ServerList
            label={t(`team.records.${resource}`)}
            empty={empty ?? t(`team.empty.${resource}`)}
            columns={columns}
            stackedOrder={stackedOrder}
            filters={filters}
            state={state}
            result={result}
        />
    );
}

export function MemberRecords({ member, resource }: { member: MemberKey; resource: Resource }) {
    const { pathname, search, state: parentState } = useLocation();
    const { can } = useAccountPermissions(member.accountId);
    const state = { memberReturn: { to: pathname + search, state: parentState } };
    const directory = transactionsDirectory(member.accountId);
    const transactionDetails = can("account.wallets.view") ? { directory, state } : undefined;

    switch (resource) {
        case "cards":
            return <Cards member={member} state={state} />;
        case "transactions":
            return (
                <TransactionRecords
                    scope={member}
                    useQuery={useMemberTransactionsQuery}
                    stackedOrder={[
                        "merchantname",
                        "amount",
                        "type",
                        "status",
                        "createdAt",
                        "direction",
                        "bankname",
                    ]}
                    details={transactionDetails}
                />
            );
        case "authorizations":
            return (
                <AuthorizationRecords
                    scope={member}
                    useQuery={useMemberAuthorizationsQuery}
                    stackedOrder={[
                        "merchantname",
                        "amount",
                        "status",
                        "approved",
                        "merchantcategory",
                        "merchantcountry",
                        "createdAt",
                    ]}
                    details={
                        can("account.authorizations.view")
                            ? { directory: `${directory}/authorizations`, state }
                            : undefined
                    }
                />
            );
        case "disputes":
            return (
                <DisputeRecords
                    scope={member}
                    useQuery={useMemberDisputesQuery}
                    stackedOrder={[
                        "reason",
                        "amount",
                        "wallet",
                        "status",
                        "createdAt",
                        "currency",
                        "resolvedat",
                    ]}
                    details={transactionDetails}
                />
            );
    }
}
