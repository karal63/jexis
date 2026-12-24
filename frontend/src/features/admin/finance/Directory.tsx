import { filterOptions, useRecordFormat } from "@/features/records/recordFormat";
import type { ListOptions } from "@/shared/lib/useServerList";
import { AdminTable } from "../AdminTable";
import { companyName, secondaryStyle } from "../companyInfo";
import {
    catalog,
    related,
    localTime,
    type Directory,
    type FinanceRow,
    type Scope,
} from "./catalog";
import { CompanyReference, SourceLink } from "./Links";

const transfers = ["INBOUND_TRANSFER", "OUTBOUND_TRANSFER"];
const movementStates = ["PROCESSING", "COMPLETED", "RETURNED", "FAILED", "CANCELED"];

function useDirectory(section: Directory) {
    const { t, value } = useRecordFormat();
    const filter = (name: string, label: string, options: string[]) => ({
        name,
        label,
        options: filterOptions(t, options),
    });
    const status = (states: string[]) => filter("status", t("team.status"), states);
    const type = (types: string[]) => filter("type", t("team.type"), types);
    const filters: ListOptions<FinanceRow>["filters"] = [];
    let search = t("finance.search");
    switch (section) {
        case "wallets":
            search = t("wallets.search");
            break;
        case "external-accounts":
            search = t("finance.bankSearch");
            filters.push({
                name: "isDefault",
                label: t("bankAccounts.defaultPayout"),
                options: [
                    { value: "true", label: t("bankAccounts.defaultPayout") },
                    { value: "false", label: t("finance.otherBank") },
                ],
            });
            break;
        case "cards":
            filters.push(status(["active", "inactive", "canceled"]), type(["virtual", "physical"]));
            search = t("cards.search");
            break;
        case "card-holders":
            filters.push(status(["active", "inactive"]));
            break;
        case "transactions":
            search = t("transactions.search");
            filters.push(
                status(movementStates),
                type([
                    ...transfers,
                    "CARD_AUTHORIZATION",
                    "CARD_TRANSACTION",
                    "CARD_REFUND",
                    "CARD_REVERSAL",
                    "FEE",
                    "ADJUSTMENT",
                ]),
                filter("direction", t("team.direction"), ["CREDIT", "DEBIT"]),
            );
            break;
        case "transfers":
            filters.push(
                status([...movementStates, "UNCONFIRMED", "AWAITING_EVENT", "REJECTED"]),
                type(transfers),
            );
            search = t("finance.transferSearch");
            break;
        case "authorizations":
            filters.push(
                status(["PENDING", "CLOSED", "REVERSED"]),
                filter("approved", t("team.approval"), ["true", "false"]),
            );
            search = t("transactions.mySearch");
            break;
        case "disputes":
            filters.push(
                status([
                    "NEEDS_RESPONSE",
                    "WARNING_NEEDS_RESPONSE",
                    "UNDER_REVIEW",
                    "WON",
                    "LOST",
                    "EXPIRED",
                ]),
                filter("reason", t("team.reason"), [
                    "canceled",
                    "duplicate",
                    "fraudulent",
                    "merchandise_not_as_described",
                    "no_valid_authorization",
                    "not_received",
                    "other",
                    "service_not_as_described",
                ]),
            );
            break;
    }
    function title(row: FinanceRow) {
        const { merchant } = related(row);
        const digits = row.last4 ?? row.bankAccountLast4;
        const suffix = digits ? " •• " + digits : "";
        if (section === "cards") return (row.brand ?? t("audit.resource.CARD")) + suffix;
        if (section === "external-accounts") return row.bankName + suffix;
        return (
            row.name ||
            merchant ||
            (row.bankName && row.bankName + suffix) ||
            (row.type && value(row.type)) ||
            row.id
        );
    }
    return { filters, search, title };
}

export function Status({ row }: { row: FinanceRow }) {
    const { t, value } = useRecordFormat();
    const label = row.isDeleted
        ? t("admin.deleted")
        : row.replacementPending
          ? t("finance.replacement")
          : row.approved != null
            ? value(String(row.approved))
            : row.status
              ? value(row.status)
              : row.isDefault
                ? t("bankAccounts.defaultPayout")
                : t("admin.open");
    const warning =
        row.reconcile ||
        row.approved === false ||
        row.replacementPending ||
        [
            "FAILED",
            "RETURNED",
            "UNCONFIRMED",
            "REJECTED",
            "NEEDS_RESPONSE",
            "WARNING_NEEDS_RESPONSE",
        ].includes(row.status ?? "");
    return (
        <span
            className={
                "inline-flex rounded-full px-2.5 py-1 text-xs font-medium " +
                (warning ? "bg-danger-bg text-danger" : "bg-muted text-foreground")
            }
        >
            {label}
        </span>
    );
}

export function Money({ row }: { row: FinanceRow }) {
    const { amount } = useRecordFormat();
    const units = row.availableBalance ?? row.amount;
    return (
        <span className="tabular-nums">
            {units != null && row.currency
                ? amount({ amount: units, currency: row.currency }, { currencyDisplay: "code" })
                : (row.currency?.toUpperCase() ?? "—")}
            {row.merchantAmount != null && row.merchantCurrency && (
                <span className={secondaryStyle}>
                    {amount(
                        { amount: row.merchantAmount, currency: row.merchantCurrency },
                        { currencyDisplay: "code" },
                    )}
                </span>
            )}
        </span>
    );
}

export function FinancialDirectory({ section, scope }: { section: Directory; scope: Scope }) {
    const { t, date, value } = useRecordFormat();
    const { filters, search, title } = useDirectory(section);
    const label = t(catalog[section].label);
    const money =
        section === "transactions" ||
        section === "authorizations" ||
        section === "disputes" ||
        section === "transfers";
    const columns: ListOptions<FinanceRow>["columns"] = [
        {
            id: "record",
            label,
            sortBy:
                section === "wallets" || section === "card-holders"
                    ? "name"
                    : section === "external-accounts"
                      ? "bankName"
                      : undefined,
            render: (row) => (
                <>
                    <SourceLink source={section} id={row.id} scope={scope}>
                        {title(row)}
                    </SourceLink>
                    {title(row) !== row.id && <span className={secondaryStyle}>{row.id}</span>}
                </>
            ),
        },
        {
            id: "company",
            label: t("audit.resource.ACCOUNT"),
            render: (row) => {
                const { company, accountId, wallet } = related(row);
                return (
                    <>
                        {accountId && (
                            <CompanyReference
                                id={accountId}
                                name={company && companyName(company)}
                            />
                        )}
                        <span className={secondaryStyle}>
                            {wallet?.name ?? row.walletName ?? accountId}
                        </span>
                    </>
                );
            },
        },
        {
            id: "status",
            label: t("admin.status"),
            render: (row) => (
                <>
                    <Status row={row} />
                    <span className={secondaryStyle}>
                        {row.approved != null
                            ? value(row.declineReason || row.status)
                            : (row.cardHolder?.name ??
                              (row.type
                                  ? value(row.type)
                                  : row.reason
                                    ? value(row.reason)
                                    : row.country))}
                    </span>
                </>
            ),
        },
        {
            id: "created",
            label: t("admin.created"),
            sortBy: "createdAt",
            render: (row) => date(localTime(row.createdAt)),
        },
    ];
    if (money || section === "wallets")
        columns.push({
            id: "amount",
            label: t(money ? "team.amount" : "wallets.balance"),
            sortBy: section === "transfers" ? undefined : money ? "amount" : "balance",
            render: (row) => <Money row={row} />,
        });
    return (
        <AdminTable<FinanceRow>
            endpoint={"/admin/" + section}
            scope={scope}
            label={label}
            searchPlaceholder={search}
            filters={filters}
            empty={t("admin.nothingFound")}
            defaultSort={{ sortBy: "createdAt", sortDirection: "desc" }}
            stackedOrder={["record", "status", "company", "amount", "created"]}
            columns={columns}
        />
    );
}
