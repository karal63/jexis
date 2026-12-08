import { useState } from "react";
import { getApiError } from "@/shared/api/apiError";
import { useI18n } from "@/shared/i18n/useI18n";
import { useNotify } from "@/shared/lib/notifications";
import { Button } from "@/shared/ui/button";
import { Dialog } from "@/shared/ui/dialog";
import { listFieldClass } from "@/shared/ui/server-list";
import { CardholderAddressFields } from "./CardholderAddressFields";
import { billingAddressOf, readBillingAddress } from "./cardholderAddress";
import { cardholderName, cardholderStatusLabel } from "./cardholderLabels";
import {
    cardholderStatuses,
    useDeleteCardholderMutation,
    useUpdateCardholderMutation,
    type Cardholder,
    type CardholderStatus,
} from "./cardholdersApi";

export function CardholderActionDialog({
    accountId,
    cardholder,
    action,
    onClose,
    onSuccess,
}: {
    accountId: string;
    cardholder: Cardholder;
    action: "edit" | "delete";
    onClose: () => void;
    onSuccess: () => void;
}) {
    const { t } = useI18n();
    const notify = useNotify();
    const [edit, editResult] = useUpdateCardholderMutation();
    const [remove, removeResult] = useDeleteCardholderMutation();
    const deleting = action === "delete";
    const { error, isLoading } = deleting ? removeResult : editResult;
    const [invalidAddress, setInvalidAddress] = useState(false);

    async function submit(form: HTMLFormElement) {
        if (isLoading) return;
        const key = { accountId, cardholderId: cardholder.id };
        try {
            if (deleting) {
                await remove(key).unwrap();
            } else {
                const billingAddress = readBillingAddress(form);
                setInvalidAddress(!billingAddress);
                if (!billingAddress) return;
                const status = new FormData(form).get("status") as CardholderStatus;
                await edit({ ...key, billingAddress, status }).unwrap();
            }
            notify({ tone: "success", message: t(`cardholders.success.${action}`) });
            onSuccess();
        } catch {
            // The mutation error is rendered beside the form.
        }
    }

    return (
        <Dialog
            title={t(`cardholders.action.${action}`)}
            description={t(`cardholders.description.${action}`, {
                name: cardholderName(cardholder.user),
            })}
            alert={deleting}
            onClose={() => {
                if (!isLoading) onClose();
            }}
        >
            <form
                className="mt-4 space-y-4"
                onSubmit={(event) => {
                    event.preventDefault();
                    void submit(event.currentTarget);
                }}
            >
                {!deleting && (
                    <div className="max-h-[52dvh] space-y-4 overflow-y-auto p-1">
                        <label className="grid gap-1.5 text-sm font-medium">
                            {t("team.status")}
                            <select
                                className={listFieldClass}
                                name="status"
                                defaultValue={cardholder.status}
                                disabled={isLoading}
                            >
                                {cardholderStatuses.map((status) => (
                                    <option key={status} value={status}>
                                        {cardholderStatusLabel(t, status)}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <CardholderAddressFields
                            initialAddress={billingAddressOf(cardholder)}
                            disabled={isLoading}
                        />
                    </div>
                )}
                {(invalidAddress || error) && (
                    <p role="alert" className="text-sm text-danger">
                        {invalidAddress
                            ? t("cardholders.invalidAddress")
                            : getApiError(error, t).message}
                    </p>
                )}
                <div className="flex flex-wrap justify-end gap-2">
                    <Button variant="secondary" disabled={isLoading} onClick={onClose}>
                        {t("team.cancel")}
                    </Button>
                    <Button
                        type="submit"
                        disabled={isLoading}
                        className={
                            deleting
                                ? "bg-destructive text-card hover:bg-destructive/85"
                                : undefined
                        }
                    >
                        {isLoading ? t("common.wait") : t(`cardholders.confirm.${action}`)}
                    </Button>
                </div>
            </form>
        </Dialog>
    );
}
