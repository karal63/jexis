import { useState } from "react";
import { getApiError } from "@/shared/api/apiError";
import { useI18n } from "@/shared/i18n/useI18n";
import { useNotify } from "@/shared/lib/notifications";
import { Button } from "@/shared/ui/button";
import { Dialog } from "@/shared/ui/dialog";
import { listFieldClass } from "@/shared/ui/server-list";
import {
    useCloseWalletMutation,
    useCreateWalletMutation,
    useRenameWalletMutation,
    type Wallet,
} from "./walletsApi";

type WalletAction = { type: "create" } | { type: "rename" | "close"; wallet: Wallet };

export function WalletActionDialog({
    accountId,
    action,
    onClose,
    onSuccess,
}: {
    accountId: string;
    action: WalletAction;
    onClose: () => void;
    onSuccess: (wallet?: Wallet) => void;
}) {
    const { t } = useI18n();
    const notify = useNotify();
    const [create, createResult] = useCreateWalletMutation();
    const [rename, renameResult] = useRenameWalletMutation();
    const [close, closeResult] = useCloseWalletMutation();
    const { isLoading, error } = {
        create: createResult,
        rename: renameResult,
        close: closeResult,
    }[action.type];
    const wallet = action.type === "create" ? undefined : action.wallet;
    const [name, setName] = useState(wallet?.name ?? "");
    const trimmedName = name.trim();
    const closing = action.type === "close";
    const canSubmit = closing || (!!trimmedName && trimmedName !== wallet?.name);

    async function submit() {
        try {
            let result: Wallet | undefined;
            switch (action.type) {
                case "create":
                    result = await create({ accountId, name: trimmedName }).unwrap();
                    break;
                case "rename":
                    result = await rename({
                        accountId,
                        walletId: action.wallet.id,
                        name: trimmedName,
                    }).unwrap();
                    break;
                case "close":
                    await close({ accountId, walletId: action.wallet.id }).unwrap();
                    break;
            }
            notify({
                tone: "success",
                message: t(`wallets.success.${action.type}`, {
                    name: result?.name ?? wallet?.name ?? trimmedName,
                }),
            });
            onSuccess(result);
        } catch {
            // The mutation error is rendered in the dialog.
        }
    }

    return (
        <Dialog
            title={t(`wallets.action.${action.type}`)}
            description={t(`wallets.description.${action.type}`, { name: wallet?.name ?? "" })}
            onClose={() => {
                if (!isLoading) onClose();
            }}
            alert={closing}
        >
            <form
                className="mt-5 space-y-4"
                onSubmit={(event) => {
                    event.preventDefault();
                    if (canSubmit && !isLoading) void submit();
                }}
            >
                {!closing && (
                    <label className="grid gap-1.5 text-sm font-medium">
                        {t("wallets.name")}
                        <input
                            className={listFieldClass}
                            value={name}
                            onChange={(event) => setName(event.target.value)}
                            maxLength={100}
                            required
                            disabled={isLoading}
                        />
                    </label>
                )}
                {error && (
                    <p role="alert" className="text-sm text-danger">
                        {getApiError(error, t).message}
                    </p>
                )}
                <div className="flex flex-wrap justify-end gap-2">
                    <Button variant="secondary" disabled={isLoading} onClick={onClose}>
                        {t("team.cancel")}
                    </Button>
                    <Button
                        type="submit"
                        disabled={!canSubmit || isLoading}
                        className={
                            closing ? "bg-destructive text-card hover:bg-destructive/85" : undefined
                        }
                    >
                        {isLoading ? t("common.wait") : t(`wallets.confirm.${action.type}`)}
                    </Button>
                </div>
            </form>
        </Dialog>
    );
}
