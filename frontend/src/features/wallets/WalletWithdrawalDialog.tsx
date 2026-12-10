import { useState } from "react";
import { z } from "zod";
import { getApiError } from "@/shared/api/apiError";
import { useI18n } from "@/shared/i18n/useI18n";
import { useNotify } from "@/shared/lib/notifications";
import { Button } from "@/shared/ui/button";
import { Dialog } from "@/shared/ui/dialog";
import { listFieldClass } from "@/shared/ui/server-list";
import { formatWalletBalance } from "./walletBalance";
import {
    usePayoutBankAccountsQuery,
    useWithdrawFromWalletMutation,
    type PayoutBankAccount,
    type Wallet,
    type Withdrawal,
} from "./walletsApi";

const withdrawalSchema = z.object({
    requestKey: z.uuid(),
    externalAccountId: z.string().min(1),
    amount: z.number().int().positive(),
    currency: z.string().length(3),
    description: z.string().max(255).optional(),
});

function readWithdrawal(storageKey: string): Withdrawal | null {
    const stored = localStorage.getItem(storageKey);
    return stored === null ? null : withdrawalSchema.parse(JSON.parse(stored));
}

function removeWithdrawal(storageKey: string, requestKey: string) {
    if (readWithdrawal(storageKey)?.requestKey === requestKey) localStorage.removeItem(storageKey);
}

async function withWithdrawalLock(storageKey: string, update: () => Promise<void>): Promise<void> {
    return navigator.locks ? navigator.locks.request(storageKey, update) : update();
}

function amountInCents(value: string) {
    const trimmed = value.trim();
    if (!/^\d*(?:[.,]\d{0,2})?$/.test(trimmed)) return 0;
    const [whole, fraction = ""] = trimmed.split(/[.,]/);
    const amount = Number(whole + fraction.padEnd(2, "0"));
    return Number.isSafeInteger(amount) ? amount : 0;
}

export function WalletWithdrawalDialog({
    accountId,
    wallet,
    onClose,
}: {
    accountId: string;
    wallet: Wallet;
    onClose: () => void;
}) {
    const { t, locale } = useI18n();
    const notify = useNotify();
    const storageKey = `jexis:withdrawal:${accountId}:${wallet.id}`;
    const [pending, setPending] = useState(() => {
        try {
            return readWithdrawal(storageKey);
        } catch {
            return null;
        }
    });
    const [destination, setDestination] = useState("");
    const [amount, setAmount] = useState("");
    const [description, setDescription] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const bankAccounts = usePayoutBankAccountsQuery(accountId, {
        refetchOnMountOrArgChange: true,
        refetchOnFocus: true,
    });
    const [withdraw] = useWithdrawFromWalletMutation();
    const eligibleBanks = (bankAccounts.currentData ?? []).filter(
        (bank) =>
            bank.country?.toUpperCase() === "US" &&
            bank.currency?.toUpperCase() === wallet.currency.toUpperCase(),
    );
    const banksLoading = bankAccounts.isFetching || bankAccounts.isUninitialized;
    const cents = amountInCents(amount);
    const balanceExceeded = cents > 0 && cents > wallet.availableBalance;
    const canSubmit = Boolean(
        pending ||
            (!banksLoading &&
                !bankAccounts.isError &&
                eligibleBanks.some((bank) => bank.id === destination) &&
                cents > 0 &&
                !balanceExceeded),
    );

    function bankLabel(bank: PayoutBankAccount) {
        return `${bank.bankName || t("wallets.withdraw.bank")} •••• ${bank.last4}`;
    }

    async function submit() {
        setBusy(true);
        setError("");

        try {
            await withWithdrawalLock(storageKey, async () => {
                const stored = readWithdrawal(storageKey);
                if (stored && stored.requestKey !== pending?.requestKey) {
                    setPending(stored);
                    return;
                }
                if (!stored && pending) {
                    setPending(null);
                    setError(t("wallets.withdraw.resolvedElsewhere"));
                    return;
                }

                const saved = stored ?? {
                    requestKey: crypto.randomUUID(),
                    externalAccountId: destination,
                    amount: cents,
                    currency: wallet.currency,
                    description: description.trim() || undefined,
                };
                if (!stored) localStorage.setItem(storageKey, JSON.stringify(saved));

                try {
                    await withdraw({ ...saved, accountId, walletId: wallet.id }).unwrap();
                } catch (failure) {
                    setPending(saved);
                    const apiError = getApiError(failure, t);
                    if (
                        !stored &&
                        [400, 403, 404, 422].some((status) => status === apiError.status)
                    ) {
                        removeWithdrawal(storageKey, saved.requestKey);
                        setPending(null);
                    }
                    setError(apiError.message);
                    return;
                }

                try {
                    removeWithdrawal(storageKey, saved.requestKey);
                } catch {
                    // Reopening a saved successful request safely replays the same key.
                }
                notify({ tone: "success", message: t("wallets.withdraw.submitted") });
                onClose();
            });
        } catch {
            setError(t("wallets.withdraw.storageError"));
        } finally {
            setBusy(false);
        }
    }

    const pendingBank = eligibleBanks.find((bank) => bank.id === pending?.externalAccountId);

    return (
        <Dialog
            title={t("wallets.action.withdraw")}
            description={t(pending ? "wallets.withdraw.pending" : "wallets.withdraw.description", {
                name: wallet.name,
            })}
            onClose={() => {
                if (!busy) onClose();
            }}
        >
            <form
                className="mt-5 max-h-[60dvh] space-y-4 overflow-y-auto p-0.5"
                onSubmit={(event) => {
                    event.preventDefault();
                    if (canSubmit && !busy) void submit();
                }}
            >
                {pending ? (
                    <div className="space-y-1 text-sm">
                        <p className="font-semibold">
                            {formatWalletBalance(
                                { ...wallet, availableBalance: pending.amount },
                                locale,
                            )}
                        </p>
                        <p>{pendingBank ? bankLabel(pendingBank) : t("wallets.withdraw.bank")}</p>
                        {pending.description && (
                            <p className="break-words text-muted-foreground">
                                {pending.description}
                            </p>
                        )}
                    </div>
                ) : (
                    <>
                        <label className="grid gap-1.5 text-sm font-medium">
                            {t("wallets.withdraw.bank")}
                            <select
                                className={listFieldClass}
                                value={destination}
                                onChange={(event) => setDestination(event.target.value)}
                                disabled={
                                    busy ||
                                    banksLoading ||
                                    bankAccounts.isError ||
                                    eligibleBanks.length === 0
                                }
                                required
                            >
                                <option value="">{t("wallets.withdraw.selectBank")}</option>
                                {!banksLoading &&
                                    !bankAccounts.isError &&
                                    eligibleBanks.map((bank) => (
                                        <option key={bank.id} value={bank.id}>
                                            {bankLabel(bank)}
                                        </option>
                                    ))}
                            </select>
                        </label>
                        {banksLoading && (
                            <p role="status" className="text-sm text-muted-foreground">
                                {t("route.loading")}
                            </p>
                        )}
                        {bankAccounts.isError ? (
                            <div className="flex items-center justify-between gap-2">
                                <p role="alert" className="text-sm text-danger">
                                    {getApiError(bankAccounts.error, t).message}
                                </p>
                                <Button
                                    variant="secondary"
                                    size="small"
                                    onClick={() => void bankAccounts.refetch()}
                                >
                                    {t("accounts.retry")}
                                </Button>
                            </div>
                        ) : !banksLoading && eligibleBanks.length === 0 ? (
                            <p className="text-sm text-muted-foreground">
                                {t("wallets.withdraw.noBanks")}
                            </p>
                        ) : null}
                        <label className="grid gap-1.5 text-sm font-medium">
                            {t("wallets.withdraw.amount", { currency: wallet.currency })}
                            <input
                                className={listFieldClass}
                                inputMode="decimal"
                                value={amount}
                                onChange={(event) => setAmount(event.target.value)}
                                maxLength={20}
                                aria-invalid={Boolean(amount && (!cents || balanceExceeded))}
                                disabled={busy}
                                required
                            />
                        </label>
                        <p className="text-sm text-muted-foreground">
                            {t("wallets.withdraw.available", {
                                balance: formatWalletBalance(wallet, locale),
                            })}
                        </p>
                        {amount && (!cents || balanceExceeded) && (
                            <p role="alert" className="text-sm text-danger">
                                {t(
                                    balanceExceeded
                                        ? "wallets.withdraw.insufficient"
                                        : "wallets.withdraw.invalidAmount",
                                )}
                            </p>
                        )}
                        <label className="grid gap-1.5 text-sm font-medium">
                            {t("wallets.withdraw.note")}
                            <input
                                className={listFieldClass}
                                value={description}
                                onChange={(event) => setDescription(event.target.value)}
                                maxLength={255}
                                disabled={busy}
                            />
                        </label>
                    </>
                )}
                {error && (
                    <p role="alert" className="text-sm text-danger">
                        {error}
                    </p>
                )}
                <div className="flex flex-wrap justify-end gap-2">
                    <Button variant="secondary" disabled={busy} onClick={onClose}>
                        {t(pending ? "wallets.withdraw.close" : "team.cancel")}
                    </Button>
                    <Button type="submit" disabled={!canSubmit || busy}>
                        {t(
                            busy
                                ? "common.wait"
                                : pending
                                  ? "wallets.withdraw.retry"
                                  : "wallets.withdraw.confirm",
                        )}
                    </Button>
                </div>
            </form>
        </Dialog>
    );
}
