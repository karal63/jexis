import type { Translator } from "@/shared/i18n/en";
import type { CardStatus } from "./cardsApi";

export const cardStatusLabel = (t: Translator, status: CardStatus) => t(`team.value.${status}`);

export const cardsDirectory = (accountId: string) => `/app/accounts/${accountId}/cards`;
export const myCardsDirectory = (accountId: string) => `/app/accounts/${accountId}/my-cards`;

export function cardTypeLabel(t: Translator, type: string) {
    return type === "virtual" || type === "physical" ? t(`team.value.${type}`) : type;
}

export function minorUnitDigits(currency: string) {
    return (
        new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions()
            .maximumFractionDigits ?? 2
    );
}

export function parseCardAmount(value: string, currency: string) {
    const digits = minorUnitDigits(currency);
    const [whole, fraction = ""] = value.trim().replace(",", ".").split(".");
    if (!/^\d+([.,]\d+)?$/.test(value.trim()) || fraction.length > digits) return null;
    const amount = Number(whole + fraction.padEnd(digits, "0"));
    return Number.isSafeInteger(amount) ? amount : null;
}

export function formatCardAmount(amount: number, currency: string, locale: string) {
    return new Intl.NumberFormat(locale, { style: "currency", currency }).format(
        amount / 10 ** minorUnitDigits(currency),
    );
}
