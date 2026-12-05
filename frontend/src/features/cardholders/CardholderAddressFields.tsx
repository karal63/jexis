import { getCountries } from "libphonenumber-js/max";
import { useMemo } from "react";
import { useI18n } from "@/shared/i18n/useI18n";
import { listFieldClass } from "@/shared/ui/server-list";
import type { BillingAddress } from "./cardholdersApi";

const textFields = ["line1", "line2", "city", "state", "postalCode"] as const;

export function CardholderAddressFields({
    initialAddress,
    disabled,
}: {
    initialAddress?: Partial<BillingAddress>;
    disabled: boolean;
}) {
    const { t, locale } = useI18n();
    const countries = useMemo(() => {
        const labels = new Intl.DisplayNames(locale, { type: "region" });
        return getCountries()
            .map((code) => ({ code, name: labels.of(code) ?? code }))
            .sort((a, b) => a.name.localeCompare(b.name, locale));
    }, [locale]);
    const savedCountry = initialAddress?.country?.toUpperCase() ?? "";
    const initialCountry = /^[A-Z]{2}$/.test(savedCountry) ? savedCountry : "";

    return (
        <fieldset disabled={disabled} className="grid gap-3 sm:grid-cols-2">
            <legend className="mb-3 text-sm font-semibold">
                {t("cardholders.billingAddress")}
            </legend>
            {textFields.map((field) => (
                <label key={field} className="grid gap-1.5 text-sm font-medium">
                    {t(`cardholders.address.${field}`)}
                    <input
                        className={listFieldClass}
                        name={field}
                        defaultValue={initialAddress?.[field] ?? ""}
                        required={field !== "line2"}
                        maxLength={255}
                        autoComplete="off"
                    />
                </label>
            ))}
            <label className="grid gap-1.5 text-sm font-medium">
                {t("cardholders.address.country")}
                <select
                    className={listFieldClass}
                    name="country"
                    defaultValue={initialCountry}
                    required
                >
                    <option value="">{t("cardholders.chooseCountry")}</option>
                    {initialCountry && !countries.some(({ code }) => code === initialCountry) && (
                        <option value={initialCountry}>{initialCountry}</option>
                    )}
                    {countries.map(({ code, name }) => (
                        <option key={code} value={code}>
                            {name}
                        </option>
                    ))}
                </select>
            </label>
        </fieldset>
    );
}
