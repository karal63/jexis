import { useState } from "react";
import { getApiError } from "@/shared/api/apiError";
import { useI18n } from "@/shared/i18n/useI18n";
import { Button } from "@/shared/ui/button";
import { FormField } from "@/shared/ui/form-field";
import { CardholderAddressFields } from "./CardholderAddressFields";
import { readBillingAddress } from "./cardholderAddress";
import { useCreateCardholderMutation, type Cardholder } from "./cardholdersApi";

export function CreateCardholderForm({
    accountId,
    userId,
    country,
    invitation,
    cancelPath,
    onCreated,
}: {
    accountId: string;
    userId: string;
    country?: string;
    invitation?: string;
    cancelPath: string;
    onCreated: (cardholder: Cardholder) => void;
}) {
    const { t } = useI18n();
    const [create, { isLoading, error }] = useCreateCardholderMutation();
    const [invalidAddress, setInvalidAddress] = useState(false);
    const apiError = error ? getApiError(error, t) : undefined;
    const submissionError =
        invitation && apiError?.code === "USER_NOT_AUTHORIZED"
            ? t("cardholders.setupLinkInvalid")
            : apiError?.message;

    async function submit(form: HTMLFormElement) {
        if (isLoading) return;
        const address = readBillingAddress(form);
        setInvalidAddress(!address);
        if (!address) return;

        const data = new FormData(form);
        const dateOfBirth = String(data.get("dateOfBirth") ?? "");
        const acceptsIssuingTerms = data.has("acceptsIssuingTerms");
        if (!dateOfBirth || !acceptsIssuingTerms) return;

        try {
            const cardholder = await create({
                accountId,
                userId,
                addressLine1: address.line1,
                addressLine2: address.line2 || undefined,
                city: address.city,
                state: address.state,
                country: address.country,
                postalCode: address.postalCode,
                dateOfBirth,
                acceptsIssuingTerms,
                invitation,
            }).unwrap();
            onCreated(cardholder);
        } catch {
            // The mutation error is rendered beside the form.
        }
    }

    return (
        <form
            className="max-w-3xl space-y-4 rounded-lg border bg-card p-5"
            onSubmit={(event) => {
                event.preventDefault();
                void submit(event.currentTarget);
            }}
        >
            <CardholderAddressFields initialAddress={{ country }} disabled={isLoading} />
            <div className="max-w-xs">
                <FormField
                    label={t("cardholders.dateOfBirth")}
                    name="dateOfBirth"
                    type="date"
                    autoComplete="bday"
                    required
                    disabled={isLoading}
                />
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                <a
                    className="text-brand-leaf underline underline-offset-2"
                    href="https://stripe.com/issuing/e-sign-disclosure/legal"
                    target="_blank"
                    rel="noreferrer"
                >
                    {t("cardholders.eSignDisclosure")}
                </a>
                <a
                    className="text-brand-leaf underline underline-offset-2"
                    href="https://stripe.com/legal/issuing/celtic-authorized-user-terms"
                    target="_blank"
                    rel="noreferrer"
                >
                    {t("cardholders.authorizedUserTerms")}
                </a>
            </div>
            <label className="flex items-start gap-2 text-sm">
                <input
                    className="mt-0.5 size-4 shrink-0 accent-brand-leaf"
                    type="checkbox"
                    name="acceptsIssuingTerms"
                    required
                    disabled={isLoading}
                />
                {t("cardholders.acceptIssuingTerms")}
            </label>
            {(invalidAddress || submissionError) && (
                <p role="alert" className="text-sm text-danger">
                    {invalidAddress ? t("cardholders.invalidAddress") : submissionError}
                </p>
            )}
            <div className="flex flex-wrap justify-end gap-2">
                <Button to={cancelPath} variant="secondary">
                    {t("team.cancel")}
                </Button>
                <Button type="submit" disabled={isLoading}>
                    {isLoading ? t("common.wait") : t("cardholders.action.create")}
                </Button>
            </div>
        </form>
    );
}
