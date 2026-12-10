import { filterOptions, valueLabel } from "@/features/records/recordFormat";
import type { Translator } from "@/shared/i18n/en";

const statuses = ["COMPLETED", "FAILED", "CANCELED", "PROCESSING", "RETURNED"];
const types = [
    "INBOUND_TRANSFER",
    "OUTBOUND_TRANSFER",
    "CARD_AUTHORIZATION",
    "CARD_TRANSACTION",
    "CARD_REFUND",
    "CARD_REVERSAL",
    "FEE",
    "ADJUSTMENT",
];

export const transactionsDirectory = (accountId: string) =>
    `/app/accounts/${accountId}/transactions`;

export function transactionTitle(
    t: Translator,
    row: { merchantName: string | null; bankName: string | null; type: string },
) {
    return row.merchantName?.trim() || row.bankName?.trim() || valueLabel(t, row.type);
}

export function transactionFilters(t: Translator) {
    return [
        { name: "status", label: t("team.status"), options: filterOptions(t, statuses) },
        { name: "type", label: t("team.type"), options: filterOptions(t, types) },
        {
            name: "direction",
            label: t("team.direction"),
            options: filterOptions(t, ["DEBIT", "CREDIT"]),
        },
    ];
}
