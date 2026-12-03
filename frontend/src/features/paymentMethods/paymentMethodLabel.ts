import type { Locale, Translator } from "@/shared/i18n/en";
import type { SavedPaymentMethod } from "./paymentMethodsApi";

const providerNames = new Map([
    ["acss_debit", "ACSS Debit"],
    ["alipay", "Alipay"],
    ["amazon_pay", "Amazon Pay"],
    ["apple_pay", "Apple Pay"],
    ["au_becs_debit", "BECS Direct Debit"],
    ["bacs_debit", "Bacs Direct Debit"],
    ["blik", "BLIK"],
    ["cashapp", "Cash App Pay"],
    ["google_pay", "Google Pay"],
    ["ideal", "iDEAL"],
    ["link", "Stripe Link"],
    ["mb_way", "MB WAY"],
    ["multibanco", "Multibanco"],
    ["p24", "Przelewy24"],
    ["paypal", "PayPal"],
    ["pix", "Pix"],
    ["revolut_pay", "Revolut Pay"],
    ["samsung_pay", "Samsung Pay"],
    ["sepa_debit", "SEPA Direct Debit"],
    ["sofort", "Sofort"],
    ["us_bank_account", "US Bank Account"],
    ["wechat_pay", "WeChat Pay"],
]);

const cardBrands = new Map([
    ["amex", "American Express"],
    ["diners", "Diners Club"],
    ["discover", "Discover"],
    ["eftpos_au", "EFTPOS"],
    ["jcb", "JCB"],
    ["link", "Stripe Link"],
    ["mastercard", "Mastercard"],
    ["unionpay", "UnionPay"],
    ["visa", "Visa"],
]);

function providerLabel(type: string) {
    return (
        providerNames.get(type) ??
        type.replaceAll("_", " ").replace(/\b[a-z]/g, (letter) => letter.toUpperCase())
    );
}

export function paymentMethodLabel(method: SavedPaymentMethod, t: Translator) {
    const { type, brand, last4, walletType } = method;
    if (type !== "card" && !brand) return type ? providerLabel(type) : t("billing.paymentMethod");

    const name = cardBrands.get(brand ?? "") ?? t("billing.card");
    const card = last4 ? `${name} •••• ${last4}` : name;
    return walletType ? `${providerLabel(walletType)} · ${card}` : card;
}

export function paymentMethodDetail(method: SavedPaymentMethod, t: Translator, locale: Locale) {
    if (method.expMonth && method.expYear) {
        return t("billing.expires", {
            expiration: `${method.expMonth.padStart(2, "0")}/${method.expYear}`,
        });
    }

    if (!method.createdAt) return undefined;
    const added = new Date(method.createdAt);
    if (Number.isNaN(added.getTime())) return undefined;
    const dateTime = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "medium" });
    return t("billing.added", { date: dateTime.format(added) });
}
