import { useState } from "react";
import { minorUnitDigits } from "@/features/cards/cardLabels";
import { useRecordFormat } from "@/features/records/recordFormat";
import { getApiError } from "@/shared/api/apiError";
import { Button } from "@/shared/ui/button";
import { Dialog } from "@/shared/ui/dialog";
import { listFieldClass } from "@/shared/ui/server-list";
import {
    type AccountTransaction,
    useDisputeQuoteQuery,
    useReportUnauthorizedPurchaseMutation,
} from "./transactionsApi";
import { transactionTitle } from "./transactionLabels";

const errors = {
    DISPUTE_INVALID_AMOUNT: "disputes.invalidAmount",
    DISPUTE_NOT_CAPTURED: "disputes.notCaptured",
    DISPUTE_STRIPE_REJECTED: "disputes.rejected",
    DISPUTE_REVIEW_REQUIRED: "disputes.reviewRequired",
    DISPUTE_ALREADY_PENDING: "disputes.alreadyPending",
    DISPUTE_QUOTE_UNAVAILABLE: "disputes.quoteUnavailable",
} as const;

export function TransactionDisputeStatus({ row }: { row: AccountTransaction }) {
    const { t, amount, date, value } = useRecordFormat();
    const dispute = row.dispute;
    const purchase = row.card && row.type === "CARD_TRANSACTION" && row.direction === "DEBIT";
    if (!dispute && !purchase) return null;
    const errorKey = dispute?.errorCode && errors[dispute.errorCode as keyof typeof errors];
    return (
        <section
            className="space-y-2 rounded-lg border bg-card p-5"
            aria-label={t("disputes.heading")}
        >
            <h2 className="font-semibold">{t("disputes.heading")}</h2>
            {dispute && (
                <div role="status" className="space-y-1 text-sm">
                    <p className="font-medium">{value(dispute.status)}</p>
                    <p>{amount(dispute)}</p>
                    {dispute.resolvedAt && (
                        <p>
                            {t("team.resolvedAt")} · {date(dispute.resolvedAt)}
                        </p>
                    )}
                    {dispute.fundsStatus && <p>{value(dispute.fundsStatus)}</p>}
                    {errorKey && <p>{t(errorKey)}</p>}
                </div>
            )}
            {purchase && (
                <a
                    className="text-sm font-medium text-brand-leaf underline"
                    href="mailto:hello@jexis.com"
                >
                    {t("disputes.contact")}
                </a>
            )}
        </section>
    );
}

export function ReportUnauthorizedDialog({
    accountId,
    row,
    onClose,
}: {
    accountId: string;
    row: AccountTransaction;
    onClose: () => void;
}) {
    const { t, amount, date } = useRecordFormat();
    const key = { accountId, transactionId: row.id };
    const quote = useDisputeQuoteQuery(key, { refetchOnMountOrArgChange: true });
    const [report, result] = useReportUnauthorizedPurchaseMutation();
    const [confirmed, setConfirmed] = useState(false);
    const [enteredAmount, setEnteredAmount] = useState<string>();
    const [invalidAmount, setInvalidAmount] = useState(false);

    const draft = row.dispute?.id && row.dispute.reason === "fraudulent" ? row.dispute : null;
    const limit = quote.currentData?.amount;
    const currency = quote.currentData?.currency ?? row.currency;
    const digits = minorUnitDigits(currency);
    const initial = draft?.amount ?? limit;
    const units = initial?.padStart(digits + 1, "0");
    const formatted =
        units && digits ? `${units.slice(0, -digits)}.${units.slice(-digits)}` : units;

    async function submit() {
        if (!confirmed || !limit || result.isLoading) return;
        const match = /^(\d+)(?:[.,](\d+))?$/.exec((enteredAmount ?? formatted ?? "").trim());
        const fraction = match?.[2] ?? "";
        const requested =
            match && fraction.length <= digits && match[1].length <= 19
                ? BigInt(match[1] + fraction.padEnd(digits, "0"))
                : 0n;
        if (requested <= 0n || requested > BigInt(limit)) {
            setInvalidAmount(true);
            return;
        }
        try {
            await report({ ...key, amount: requested.toString() }).unwrap();
            onClose();
        } catch {
            // The request error is rendered in the dialog.
        }
    }

    const requestError = result.error && getApiError(result.error, t);
    const requestKey = requestError && errors[requestError.code as keyof typeof errors];

    return (
        <Dialog
            title={t("disputes.report")}
            description={t("disputes.reportDescription")}
            onClose={() => {
                if (!result.isLoading) onClose();
            }}
        >
            <form
                className="mt-4 space-y-4"
                onSubmit={(event) => {
                    event.preventDefault();
                    void submit();
                }}
            >
                <p className="text-sm">
                    {transactionTitle(t, row)} · {date(row.createdAt)} · {amount(row)}
                </p>
                {quote.isError ? (
                    <div className="space-y-2" role="alert">
                        <p>{t("disputes.quoteUnavailable")}</p>
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={() => void quote.refetch()}
                        >
                            {t("accounts.retry")}
                        </Button>
                    </div>
                ) : quote.isFetching ? (
                    <p role="status">{t("route.loading")}</p>
                ) : (
                    <label className="grid gap-1.5 text-sm font-medium">
                        {t("disputes.amount", { currency: currency.toUpperCase() })}
                        <input
                            className={listFieldClass}
                            inputMode="decimal"
                            value={enteredAmount ?? formatted ?? ""}
                            readOnly={Boolean(draft)}
                            disabled={result.isLoading}
                            onChange={(event) => {
                                setInvalidAmount(false);
                                setEnteredAmount(event.target.value);
                            }}
                        />
                        <span className="font-normal text-muted-foreground">
                            {t("disputes.refundHint")}
                        </span>
                    </label>
                )}
                {(invalidAmount || limit === "0") && (
                    <p role="alert">{t("disputes.invalidAmount")}</p>
                )}
                <label className="flex items-start gap-2 text-sm">
                    <input
                        type="checkbox"
                        className="mt-0.5"
                        checked={confirmed}
                        disabled={result.isLoading}
                        onChange={(event) => setConfirmed(event.target.checked)}
                    />
                    {t("disputes.confirm")}
                </label>
                {requestError && (
                    <p role="alert">{requestKey ? t(requestKey) : requestError.message}</p>
                )}
                <div className="flex justify-end gap-2">
                    <Button
                        type="button"
                        variant="secondary"
                        disabled={result.isLoading}
                        onClick={onClose}
                    >
                        {t("disputes.cancel")}
                    </Button>
                    <Button
                        type="submit"
                        disabled={
                            !confirmed ||
                            !limit ||
                            limit === "0" ||
                            quote.isFetching ||
                            quote.isError ||
                            result.isLoading
                        }
                    >
                        {t(result.isLoading ? "common.wait" : "disputes.submit")}
                    </Button>
                </div>
            </form>
        </Dialog>
    );
}
