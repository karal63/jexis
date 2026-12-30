import { useRecordFormat } from "@/features/records/recordFormat";
import { useI18n } from "@/shared/i18n/useI18n";

export const resourceKeys = ["max_cards", "max_members", "max_wallets"];

export type Price = {
    id: string;
    stripePriceId: string | null;
    currency: string;
    unitAmount: number;
    interval: "month" | "year";
    intervalCount: number;
    active: boolean;
};
export type Plan = {
    id: string;
    name: string;
    code: string;
    description: string | null;
    status: "PUBLISHED" | "DRAFT";
    canPublish: boolean;
    defaultPrice: Price | null;
};
export type PriceDraft = Pick<Price, "unitAmount" | "currency" | "intervalCount" | "interval">;

export function usePriceFormat() {
    const { t, locale } = useI18n();
    const { amount } = useRecordFormat();
    const priceAmount = (price: PriceDraft) =>
        amount({ amount: price.unitAmount, currency: price.currency });
    function period({ interval, intervalCount }: PriceDraft) {
        return intervalCount === 1
            ? t(`admin.${interval}`)
            : new Intl.NumberFormat(locale, {
                  style: "unit",
                  unit: interval,
                  unitDisplay: "long",
              }).format(intervalCount);
    }
    const priceLabel = (price: PriceDraft) => priceAmount(price) + " / " + period(price);
    return { t, priceAmount, period, priceLabel };
}
