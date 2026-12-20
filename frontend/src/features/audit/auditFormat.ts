import { en, type TranslationKey, type Translator } from "@/shared/i18n/en";
import { useRecordFormat, valueLabel } from "@/features/records/recordFormat";
import type { AuditEvent } from "./auditApi";

function translated(t: Translator, key: string, fallback: string) {
    return Object.hasOwn(en, key) ? t(key as TranslationKey) : fallback;
}

function fieldLabel(t: Translator, key: string) {
    if (key === "role") return t("team.role");
    if (key === "displayName") return t("team.displayName");
    if (key === "card") return t("audit.resource.CARD");
    if (key.startsWith("limit.")) return translated(t, "cards.interval." + key.slice(6), key);
    return translated(t, "audit." + key, key);
}

export function useAuditFormat(entry: AuditEvent) {
    const { t, amount, calendarDate } = useRecordFormat();
    const meta = entry.metadata;
    const currency = meta?.currency;
    function format(key: string, value: string | null) {
        if (key === "role") {
            return value ? translated(t, "team.role." + value, value) : t("audit.noMembership");
        }
        if (key === "displayName") return value ?? t("audit.defaultName");
        if (key.startsWith("limit.")) {
            if (value == null) return t("audit.noLimit");
            return currency ? amount({ amount: value, currency }) : value;
        }
        if (value == null) return null;
        if (key === "amount" && currency) return amount({ amount: value, currency });
        if (value === "UPDATED" && entry.resourceType === "ACCOUNT") return t("audit.UPDATED");
        if (key === "arrival") return calendarDate(value);
        if (
            [
                "status",
                "cancellation",
                "setupLink",
                "billingAddress",
                "paymentMethod",
                "fundsStatus",
            ].includes(key)
        ) {
            return translated(t, "audit." + value, valueLabel(t, value));
        }
        return value;
    }

    const changes = Object.entries(entry.changes).map(([key, change]) => ({
        key,
        field: fieldLabel(t, key),
        before: format(key, change.before),
        after: format(key, change.after),
    }));
    const transferAmount =
        meta?.amount && currency
            ? amount({ amount: meta.amount.replace(/^-/, ""), currency })
            : undefined;
    const direction =
        meta?.direction && t(meta.direction === "CREDIT" ? "audit.deposit" : "audit.withdrawal");
    return { t, changes, transferAmount, direction };
}
