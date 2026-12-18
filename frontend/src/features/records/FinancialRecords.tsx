import { ServerList } from "@/shared/ui/server-list";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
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
    type Card,
    type Dispute,
    type MemberKey,
    type Transaction,
} from "@/features/members/membersApi";
import { transactionFilters, transactionTitle } from "@/features/transactions/transactionLabels";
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

function Cards({ member }: { member: MemberKey }) {
    const { t, date, value } = useRecordFormat();
    const columns = [
        column<Card>(t, "last4", "team.last4", (row) =>
            row.last4 ? `•••• ${row.last4}` : emptyValue,
        ),
        column<Card>(t, "status", "team.status", (row) => value(row.status)),
        column<Card>(t, "brand", "team.brand", (row) => row.brand),
        column<Card>(t, "type", "team.type", (row) => value(row.type)),
        column<Card>(t, "cardholder", "team.cardholder", (row) => row.cardHolder?.name),
        column<Card>(t, "wallet", "team.wallet", (row) => row.treasuryAccount?.name),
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
                className="font-semibold text-brand-leaf underline-offset-4 hover:underline"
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
}: {
    scope: Scope;
    useQuery: RecordsQuery<Transaction, Scope>;
    details?: RecordDetails;
}) {
    const { t, date, value, amount } = useRecordFormat();
    const columns = [
        activityNameColumn<Transaction>(t, details, "transactions.transaction", (row) =>
            transactionTitle(t, row),
        ),
        column<Transaction>(t, "amount", "team.amount", amount),
        column<Transaction>(t, "status", "team.status", (row) => value(row.status)),
        column<Transaction>(t, "type", "team.type", (row) => value(row.type)),
        column<Transaction>(t, "direction", "team.direction", (row) => value(row.direction)),
        column<Transaction>(t, "bankname", "team.bank", (row) => row.bankName),
        column<Transaction>(t, "createdAt", "team.createdAt", (row) => date(row.createdAt)),
    ];
    return (
        <Records
            resource="transactions"
            scope={scope}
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
    empty,
    showCard,
    showAccountDetails,
    action,
}: {
    scope: Scope;
    useQuery: RecordsQuery<Authorization, Scope>;
    details?: RecordDetails;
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
        ...(showAccountDetails
            ? [
                  column<Authorization>(
                      t,
                      "declineReason",
                      "transactions.declineReason",
                      (row) => {
                          if (!row.declineReason) return null;
                          const reason = value(row.declineReason);
                          return reason === row.declineReason
                              ? reason.replaceAll("_", " ")
                              : reason;
                      },
                      false,
                  ),
              ]
            : []),
        column<Authorization>(
            t,
            "merchantcategory",
            "team.category",
            (row) => row.merchantCategory,
        ),
        column<Authorization>(t, "merchantcity", "team.city", (row) => row.merchantCity),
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
            columns={columns}
            filters={filters}
            useQuery={useQuery}
            empty={empty}
        />
    );
}

export function DisputeRecords<Scope>({
    scope,
    useQuery,
    showId = false,
}: {
    scope: Scope;
    useQuery: RecordsQuery<Dispute, Scope>;
    showId?: boolean;
}) {
    const { t, date, value, amount } = useRecordFormat();
    const columns = [
        column<Dispute>(t, "reason", "team.reason", (row) => value(row.reason)),
        column<Dispute>(t, "amount", "team.amount", amount),
        column<Dispute>(t, "currency", "team.currency", (row) => row.currency?.toUpperCase()),
        column<Dispute>(t, "status", "team.status", (row) => value(row.status)),
        column<Dispute>(t, "wallet", "team.wallet", (row) => row.wallet?.name),
        column<Dispute>(t, "createdAt", "team.createdAt", (row) => date(row.createdAt)),
        column<Dispute>(t, "resolvedat", "team.resolvedAt", (row) => date(row.resolvedAt)),
    ];
    if (showId) {
        columns.push(
            column<Dispute>(t, "id", "team.recordId", (row) => (
                <span className="font-mono text-xs">{row.id}</span>
            )),
        );
    }
    const filters = [
        { name: "status", label: t("team.status"), options: filterOptions(t, disputeStatuses) },
        { name: "reason", label: t("team.reason"), options: filterOptions(t, disputeReasons) },
    ];
    return (
        <Records
            resource="disputes"
            scope={scope}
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
    filters,
    useQuery,
    empty,
}: {
    resource: Resource;
    scope: Scope;
    columns: ListColumn<Row>[];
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
            filters={filters}
            state={state}
            result={result}
        />
    );
}

const memberRecords = {
    cards: Cards,
    transactions: ({ member }: { member: MemberKey }) => (
        <TransactionRecords scope={member} useQuery={useMemberTransactionsQuery} />
    ),
    authorizations: ({ member }: { member: MemberKey }) => (
        <AuthorizationRecords scope={member} useQuery={useMemberAuthorizationsQuery} />
    ),
    disputes: ({ member }: { member: MemberKey }) => (
        <DisputeRecords scope={member} useQuery={useMemberDisputesQuery} showId />
    ),
};

export function MemberRecords({ member, resource }: { member: MemberKey; resource: Resource }) {
    const RecordList = memberRecords[resource];
    return <RecordList member={member} />;
}
