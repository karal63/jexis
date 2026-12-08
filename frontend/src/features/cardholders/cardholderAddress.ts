import type { BillingAddress, Cardholder } from "./cardholdersApi";

export function billingAddressOf(cardholder: Cardholder): BillingAddress {
    return {
        line1: cardholder.billingAddressLine1,
        line2: cardholder.billingAddressLine2 ?? "",
        city: cardholder.billingCity,
        state: cardholder.billingState,
        country: cardholder.billingCountry,
        postalCode: cardholder.billingPostalCode,
    };
}

export function readBillingAddress(form: HTMLFormElement): BillingAddress | null {
    const data = new FormData(form);
    const address = {
        line1: String(data.get("line1") ?? "").trim(),
        line2: String(data.get("line2") ?? "").trim(),
        city: String(data.get("city") ?? "").trim(),
        state: String(data.get("state") ?? "").trim(),
        country: String(data.get("country") ?? "").trim(),
        postalCode: String(data.get("postalCode") ?? "").trim(),
    };
    return address.line1 &&
        address.city &&
        address.state &&
        /^[A-Z]{2}$/.test(address.country) &&
        address.postalCode
        ? address
        : null;
}
