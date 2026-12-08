import { ServerList } from "@/shared/ui/server-list";
import type { ReactNode } from "react";
import { en, type TranslationKey, type Translator } from "@/shared/i18n/en";
import { useI18n } from "@/shared/i18n/useI18n";
import {
    useServerList,
    type ListColumn,
    type ListPage,
    type ListQuery,
} from "@/shared/lib/useServerList";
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

const emptyValue = "—";
const cardStatuses = ["active", "inactive", "canceled"];
const transactionStatuses = ["COMPLETED", "FAILED", "CANCELED", "PROCESSING"];
const transactionTypes = [
    "INBOUND_TRANSFER",
    "OUTBOUND_TRANSFER",
    "CARD_AUTHORIZATION",
    "CARD_TRANSACTION",
    "CARD_REFUND",
    "CARD_REVERSAL",
    "FEE",
    "ADJUSTMENT",
];
const authorizationStatuses = ["PENDING", "CLOSED", "REVERSED"];
const disputeStatuses = ["NEEDS_RESPONSE", "WARNING_NEEDS_RESPONSE", "UNDER_REVIEW", "WON", "LOST"];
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

function valueLabel(t: Translator, value: string) {
    const key = `team.value.${value.toLowerCase()}` as TranslationKey;
    return Object.hasOwn(en, key) ? t(key) : value;
}

function filterOptions(t: Translator, values: string[]) {
    return values.map((value) => ({ value, label: valueLabel(t, value) }));
}

function useRecordFormat() {
    const { t, locale } = useI18n();
    const dates = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });

    return {
        t,
        date: (value?: string | null) =>
            value && !Number.isNaN(Date.parse(value)) ? dates.format(new Date(value)) : emptyValue,
        value: (value?: string | null) => (value ? valueLabel(t, value) : emptyValue),
        amount: ({ amount, currency }: { amount: number; currency: string }) => {
            if (amount == null) return emptyValue;
            if (!currency || !/^[a-z]{3}$/i.test(currency))
                return `${amount} ${currency ?? ""}`.trim();
            const formatter = new Intl.NumberFormat(locale, { style: "currency", currency });
            const digits = formatter.resolvedOptions().maximumFractionDigits ?? 2;
            return formatter.format(amount / 10 ** digits);
        },
    };
}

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

export function TransactionRecords<Scope>({
    scope,
    useQuery,
}: {
    scope: Scope;
    useQuery: RecordsQuery<Transaction, Scope>;
}) {
    const { t, date, value, amount } = useRecordFormat();
    const columns = [
        column<Transaction>(t, "merchantname", "team.merchant", (row) => row.merchantName),
        column<Transaction>(t, "amount", "team.amount", amount),
        column<Transaction>(t, "status", "team.status", (row) => value(row.status)),
        column<Transaction>(t, "type", "team.type", (row) => value(row.type)),
        column<Transaction>(t, "direction", "team.direction", (row) => value(row.direction)),
        column<Transaction>(t, "bankname", "team.bank", (row) => row.bankName),
        column<Transaction>(t, "createdAt", "team.createdAt", (row) => date(row.createdAt)),
    ];
    const filters = [
        { name: "status", label: t("team.status"), options: filterOptions(t, transactionStatuses) },
        { name: "type", label: t("team.type"), options: filterOptions(t, transactionTypes) },
        {
            name: "direction",
            label: t("team.direction"),
            options: filterOptions(t, ["DEBIT", "CREDIT"]),
        },
    ];
    return (
        <Records
            resource="transactions"
            scope={scope}
            columns={columns}
            filters={filters}
            useQuery={useQuery}
        />
    );
}

function Authorizations({ member }: { member: MemberKey }) {
    const { t, date, value, amount } = useRecordFormat();
    const columns = [
        column<Authorization>(t, "merchantname", "team.merchant", (row) => row.merchantName),
        column<Authorization>(t, "amount", "team.amount", amount),
        column<Authorization>(t, "status", "team.status", (row) => value(row.status)),
        column<Authorization>(
            t,
            "approved",
            "team.approval",
            (row) => (row.approved == null ? emptyValue : value(String(row.approved))),
            false,
        ),
        column<Authorization>(
            t,
            "merchantcategory",
            "team.category",
            (row) => row.merchantCategory,
        ),
        column<Authorization>(t, "merchantcity", "team.city", (row) => row.merchantCity),
        column<Authorization>(t, "merchantcountry", "team.country", (row) => row.merchantCountry),
        column<Authorization>(t, "createdAt", "team.createdAt", (row) => date(row.createdAt)),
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
            scope={member}
            columns={columns}
            filters={filters}
            useQuery={useMemberAuthorizationsQuery}
        />
    );
}

export function DisputeRecords<Scope>({
    scope,
    useQuery,
}: {
    scope: Scope;
    useQuery: RecordsQuery<Dispute, Scope>;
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
        column<Dispute>(t, "id", "team.recordId", (row) => (
            <span className="font-mono text-xs">{row.id}</span>
        )),
    ];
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
}: {
    resource: Resource;
    scope: Scope;
    columns: ListColumn<Row>[];
    filters: NonNullable<Parameters<typeof useServerList<Row>>[0]["filters"]>;
    useQuery: RecordsQuery<Row, Scope>;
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
            empty={t(`team.empty.${resource}`)}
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
    authorizations: Authorizations,
    disputes: ({ member }: { member: MemberKey }) => (
        <DisputeRecords scope={member} useQuery={useMemberDisputesQuery} />
    ),
};

export function MemberRecords({ member, resource }: { member: MemberKey; resource: Resource }) {
    const RecordList = memberRecords[resource];
    return <RecordList member={member} />;
}
