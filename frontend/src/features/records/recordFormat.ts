import { en, type TranslationKey, type Translator } from "@/shared/i18n/en";
import { useI18n } from "@/shared/i18n/useI18n";

export const emptyValue = "—";

export function valueLabel(t: Translator, value: string) {
    const key = `team.value.${value.toLowerCase()}` as TranslationKey;
    return Object.hasOwn(en, key) ? t(key) : value;
}

export function filterOptions(t: Translator, values: readonly string[]) {
    return values.map((value) => ({ value, label: valueLabel(t, value) }));
}

export function useRecordFormat() {
    const { t, locale } = useI18n();
    const dates = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
    const calendarDates = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" });

    return {
        t,
        date: (value?: string | null) =>
            value && !Number.isNaN(Date.parse(value)) ? dates.format(new Date(value)) : emptyValue,
        calendarDate: (value: string) => calendarDates.format(new Date(value)),
        value: (value?: string | null) => (value ? valueLabel(t, value) : emptyValue),
        amount: (
            { amount, currency }: { amount: number | string; currency: string },
            options?: Pick<Intl.NumberFormatOptions, "currencyDisplay" | "signDisplay">,
        ) => {
            if (amount == null) return emptyValue;
            if (!currency || !/^[a-z]{3}$/i.test(currency))
                return `${amount} ${currency ?? ""}`.trim();
            const formatter = new Intl.NumberFormat(locale, {
                style: "currency",
                currency,
                ...options,
            });
            const digits = formatter.resolvedOptions().maximumFractionDigits ?? 2;
            if (typeof amount === "number") return formatter.format(amount / 10 ** digits);

            const negative = amount.startsWith("-");
            const units = (negative ? amount.slice(1) : amount).padStart(digits + 1, "0");
            const decimal = digits ? `${units.slice(0, -digits)}.${units.slice(-digits)}` : units;
            return formatter.format(`${negative ? "-" : ""}${decimal}` as `${number}`);
        },
    };
}
