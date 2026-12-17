import type { Authorization } from "@/features/members/membersApi";
import { getApiError } from "@/shared/api/apiError";
import { useI18n } from "@/shared/i18n/useI18n";
import { useNotify } from "@/shared/lib/notifications";
import { Button } from "@/shared/ui/button";
import { Dialog } from "@/shared/ui/dialog";
import { useFreezeAuthorizationCardMutation } from "./transactionsApi";

export function FreezeAuthorizationDialog({
    accountId,
    authorization,
    onClose,
}: {
    accountId: string;
    authorization: Authorization;
    onClose: () => void;
}) {
    const { t } = useI18n();
    const notify = useNotify();
    const [freeze, { isLoading, error }] = useFreezeAuthorizationCardMutation();

    async function confirm() {
        try {
            const card = await freeze({ accountId, authorizationId: authorization.id }).unwrap();
            notify({
                tone: "success",
                message: t(
                    card.status === "canceled" ? "disputes.cardCanceled" : "disputes.frozen",
                ),
            });
            onClose();
        } catch {
            // The request error is rendered in the dialog.
        }
    }

    return (
        <Dialog
            title={t("disputes.freeze")}
            description={t("disputes.freezeDescription", { last4: authorization.cardLast4 ?? "" })}
            onClose={() => {
                if (!isLoading) onClose();
            }}
        >
            {error && (
                <p className="mt-4 text-sm text-danger" role="alert">
                    {getApiError(error, t).message}
                </p>
            )}
            <div className="mt-4 flex justify-end gap-2">
                <Button variant="secondary" disabled={isLoading} onClick={onClose}>
                    {t("disputes.cancel")}
                </Button>
                <Button disabled={isLoading} onClick={() => void confirm()}>
                    {t(isLoading ? "common.wait" : "disputes.freeze")}
                </Button>
            </div>
        </Dialog>
    );
}
