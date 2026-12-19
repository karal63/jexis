import { Plus, X } from "lucide-react";
import { useState } from "react";
import { getApiError } from "@/shared/api/apiError";
import { useI18n } from "@/shared/i18n/useI18n";
import { useNotify } from "@/shared/lib/notifications";
import { Button } from "@/shared/ui/button";
import { Dialog } from "@/shared/ui/dialog";
import { listFieldClass } from "@/shared/ui/server-list";
import { cardStatusLabel, minorUnitDigits, parseCardAmount } from "./cardLabels";
import {
    cardStatuses,
    replacementReasons,
    spendingIntervals,
    useDeleteCardMutation,
    useEditCardMutation,
    useReplaceCardMutation,
    useSimulateCardPaymentMutation,
    type Card,
    type CardKey,
    type CardStatus,
    type ReplacementReason,
    type SpendingInterval,
    type SpendingLimit,
} from "./cardsApi";

export type CardAction = "edit" | "editLimits" | "replace" | "delete" | "testPayment";

export function CardActionDialog({
    action: requestedAction,
    card,
    cardKey,
    onClose,
    onComplete,
}: {
    action: CardAction;
    card: Card;
    cardKey: CardKey;
    onClose: () => void;
    onComplete: (card?: Card) => void;
}) {
    const { t } = useI18n();
    const limitsOnly = requestedAction === "editLimits";
    const action = limitsOnly ? "edit" : requestedAction;
    const notify = useNotify();
    const [edit, editResult] = useEditCardMutation();
    const [replace, replaceResult] = useReplaceCardMutation();
    const [remove, deleteResult] = useDeleteCardMutation();
    const [simulate, simulateResult] = useSimulateCardPaymentMutation();
    const result = {
        edit: editResult,
        replace: replaceResult,
        delete: deleteResult,
        testPayment: simulateResult,
    }[action];
    const pending = result.isLoading;
    const [status, setStatus] = useState(card.status);
    const [validation, setValidation] = useState<
        "cards.invalidAmount" | "cards.invalidPaymentAmount" | "cards.duplicateInterval" | null
    >(null);
    const [limits, setLimits] = useState(() => {
        if (limitsOnly && !card.spendingLimits?.length) {
            return [{ id: 0, interval: spendingIntervals[0], amount: "" }];
        }
        return (card.spendingLimits ?? []).map(({ interval, amount }, id) => ({
            id,
            interval,
            amount: String(amount / 10 ** minorUnitDigits(card.currency)),
        }));
    });
    const [nextId, setNextId] = useState(limits.length);
    const pendingReason = card.pendingReplacementReason;
    const currency = card.currency.toUpperCase();

    async function submit(data: FormData) {
        setValidation(null);
        let replacement: Card | undefined;
        try {
            switch (action) {
                case "edit": {
                    const spendingLimits: SpendingLimit[] = [];
                    if (status !== "canceled") {
                        for (const limit of limits) {
                            const amount = parseCardAmount(limit.amount, currency);
                            if (amount === null) return setValidation("cards.invalidAmount");
                            spendingLimits.push({ amount, interval: limit.interval });
                        }
                        if (
                            new Set(limits.map(({ interval }) => interval)).size !== limits.length
                        ) {
                            return setValidation("cards.duplicateInterval");
                        }
                    }
                    const previous = card.spendingLimits ?? [];
                    const limitsChanged =
                        status !== "canceled" &&
                        (previous.length !== spendingLimits.length ||
                            spendingLimits.some(
                                ({ interval, amount }) =>
                                    !previous.some(
                                        (row) => row.interval === interval && row.amount === amount,
                                    ),
                            ));
                    await edit({
                        ...cardKey,
                        status: limitsOnly || status === card.status ? undefined : status,
                        spendingLimits: limitsChanged ? spendingLimits : undefined,
                    }).unwrap();
                    break;
                }
                case "replace":
                    replacement = await replace({
                        ...cardKey,
                        replacementReason:
                            pendingReason ?? (data.get("replacementReason") as ReplacementReason),
                    }).unwrap();
                    break;
                case "delete":
                    await remove(cardKey).unwrap();
                    break;
                case "testPayment": {
                    const amount = parseCardAmount(String(data.get("amount")), currency);
                    if (!amount) return setValidation("cards.invalidPaymentAmount");
                    await simulate({
                        ...cardKey,
                        amount,
                        currency: currency.toLowerCase(),
                    }).unwrap();
                    break;
                }
            }
            notify({ tone: "success", message: t(`cards.success.${action}`) });
            onComplete(replacement);
        } catch {
            // The mutation error is rendered in the dialog.
        }
    }

    return (
        <Dialog
            title={t(`cards.${requestedAction}`)}
            description={t(`cards.description.${requestedAction}`, { last4: card.last4 })}
            alert={action === "delete" || action === "replace"}
            onClose={() => {
                if (!pending) onClose();
            }}
        >
            <form
                className="mt-4 space-y-4"
                onSubmit={(event) => {
                    event.preventDefault();
                    if (!pending) void submit(new FormData(event.currentTarget));
                }}
            >
                {action === "edit" && (
                    <div className="max-h-[50dvh] space-y-4 overflow-y-auto p-1">
                        {!limitsOnly && (
                            <label className="grid gap-1.5 text-sm font-medium">
                                {t("team.status")}
                                <select
                                    className={listFieldClass}
                                    name="status"
                                    value={status}
                                    onChange={(event) =>
                                        setStatus(event.target.value as CardStatus)
                                    }
                                    disabled={pending}
                                >
                                    {cardStatuses.map((status) => (
                                        <option key={status} value={status}>
                                            {cardStatusLabel(t, status)}
                                        </option>
                                    ))}
                                </select>
                            </label>
                        )}
                        <fieldset className="space-y-2" disabled={pending || status === "canceled"}>
                            <legend className="mb-1 text-sm font-semibold">
                                {t("cards.limits")}
                            </legend>
                            {limits.map((limit) => (
                                <div
                                    key={limit.id}
                                    className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2 max-[450px]:border-b max-[450px]:pb-3 min-[450px]:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)_auto]"
                                >
                                    <label className="grid gap-1.5 text-sm">
                                        {t("cards.amount", { currency })}
                                        <input
                                            className={listFieldClass}
                                            inputMode="decimal"
                                            value={limit.amount}
                                            required
                                            onChange={(event) => {
                                                const amount = event.target.value;
                                                setLimits(
                                                    limits.map((row) =>
                                                        row.id === limit.id
                                                            ? { ...row, amount }
                                                            : row,
                                                    ),
                                                );
                                            }}
                                        />
                                    </label>
                                    <label className="grid gap-1.5 text-sm max-[450px]:col-span-2">
                                        {t("cards.interval")}
                                        <select
                                            className={listFieldClass}
                                            value={limit.interval}
                                            onChange={(event) => {
                                                const interval = event.target
                                                    .value as SpendingInterval;
                                                setLimits(
                                                    limits.map((row) =>
                                                        row.id === limit.id
                                                            ? { ...row, interval }
                                                            : row,
                                                    ),
                                                );
                                            }}
                                        >
                                            {spendingIntervals.map((interval) => (
                                                <option key={interval} value={interval}>
                                                    {t(`cards.interval.${interval}`)}
                                                </option>
                                            ))}
                                        </select>
                                    </label>
                                    <Button
                                        variant="secondary"
                                        size="small"
                                        className="size-9 p-0 max-[450px]:col-start-2 max-[450px]:row-start-1"
                                        aria-label={t("cards.removeLimit")}
                                        onClick={() =>
                                            setLimits(limits.filter((row) => row.id !== limit.id))
                                        }
                                    >
                                        <X size={15} aria-hidden="true" />
                                    </Button>
                                </div>
                            ))}
                            <Button
                                variant="secondary"
                                size="small"
                                disabled={limits.length >= spendingIntervals.length}
                                onClick={() => {
                                    const interval = spendingIntervals.find(
                                        (value) => !limits.some((item) => item.interval === value),
                                    );
                                    if (!interval) return;
                                    setLimits([...limits, { id: nextId, interval, amount: "" }]);
                                    setNextId(nextId + 1);
                                }}
                            >
                                <Plus size={15} aria-hidden="true" />
                                {t("cards.addLimit")}
                            </Button>
                        </fieldset>
                    </div>
                )}
                {action === "replace" && (
                    <label className="grid gap-1.5 text-sm font-medium">
                        {t("team.reason")}
                        <select
                            className={listFieldClass}
                            name="replacementReason"
                            defaultValue={pendingReason ?? ""}
                            disabled={pending || !!pendingReason}
                            required
                        >
                            <option value="">{t("cards.choose")}</option>
                            {replacementReasons.map((reason) => (
                                <option key={reason} value={reason}>
                                    {t(`cards.reason.${reason}`)}
                                </option>
                            ))}
                        </select>
                    </label>
                )}
                {action === "testPayment" && (
                    <label className="grid gap-1.5 text-sm font-medium">
                        {t("cards.amount", { currency })}
                        <input
                            className={listFieldClass}
                            name="amount"
                            inputMode="decimal"
                            required
                            disabled={pending}
                        />
                    </label>
                )}
                {(validation || result.error) && (
                    <p role="alert" className="text-sm text-danger">
                        {validation ? t(validation) : getApiError(result.error, t).message}
                    </p>
                )}
                <div className="flex flex-wrap justify-end gap-2">
                    <Button variant="secondary" disabled={pending} onClick={onClose}>
                        {t("team.cancel")}
                    </Button>
                    <Button
                        type="submit"
                        disabled={pending}
                        className={
                            action === "delete"
                                ? "bg-destructive text-card hover:bg-destructive/85"
                                : undefined
                        }
                    >
                        {pending ? t("common.wait") : t(`cards.confirm.${action}`)}
                    </Button>
                </div>
            </form>
        </Dialog>
    );
}
