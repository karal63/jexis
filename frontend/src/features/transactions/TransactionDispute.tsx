import { useState } from "react";
import { minorUnitDigits } from "@/features/cards/cardLabels";
import { useRecordFormat } from "@/features/records/recordFormat";
import { getApiError } from "@/shared/api/apiError";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Dialog } from "@/shared/ui/dialog";
import { listFieldClass } from "@/shared/ui/server-list";
import {
    type AccountTransaction,
    type TransactionDispute,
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

type Milestone = {
    label: string;
    at?: string | null;
    detail?: string;
    tone?: "success" | "attention";
};

function DisputeTimeline({ dispute }: { dispute: TransactionDispute }) {
    const { t, date, value } = useRecordFormat();
    const { status, reportedAt, openedAt, resolvedAt, fundsStatus, fundsChangedAt } = dispute;
    const milestones: Milestone[] = [];

    if (reportedAt) {
        milestones.push({ label: t("disputes.reportReceived"), at: reportedAt });
    } else if (openedAt) {
        milestones.push({ label: t("disputes.opened"), at: openedAt });
    }

    if (status === "UNDER_REVIEW" || status === "WON" || status === "LOST") {
        milestones.push({
            label: t("disputes.submittedToStripe"),
            detail: status === "UNDER_REVIEW" ? value(status) : undefined,
        });
    }

    if (status !== "UNDER_REVIEW") {
        const errorKey = dispute.errorCode && errors[dispute.errorCode as keyof typeof errors];
        milestones.push({
            label:
                status === "WON"
                    ? t("disputes.won")
                    : status === "LOST"
                      ? t("disputes.lost")
                      : status === "EXPIRED"
                        ? t("disputes.expired")
                        : value(status),
            at: resolvedAt,
            detail: errorKey ? t(errorKey) : undefined,
            tone:
                status === "WON"
                    ? "success"
                    : errorKey || status === "LOST"
                      ? "attention"
                      : undefined,
        });
    }

    if (fundsStatus) {
        const funds: Milestone = {
            label: value(fundsStatus),
            at: fundsChangedAt,
            tone: fundsStatus === "REINSTATED" ? "success" : undefined,
        };
        // A provisional credit can arrive before Stripe closes the dispute.
        if (fundsChangedAt && resolvedAt && Date.parse(fundsChangedAt) < Date.parse(resolvedAt)) {
            milestones.splice(-1, 0, funds);
        } else {
            milestones.push(funds);
        }
    }

    return (
        <ol aria-label={t("disputes.timeline")} aria-live="polite">
            {milestones.map(({ label, at, detail, tone }, index) => {
                const latest = index === milestones.length - 1;
                return (
                    <li
                        key={label}
                        className="relative grid grid-cols-[0.75rem_minmax(0,1fr)] gap-3 pb-5 before:absolute before:top-2.5 before:-bottom-2.5 before:left-[5.5px] before:w-px before:bg-border last:pb-0 last:before:hidden"
                    >
                        <span
                            aria-hidden="true"
                            className={cn(
                                "relative mt-1 size-3 rounded-full border-2 border-card",
                                tone === "success" || latest
                                    ? "bg-brand-leaf"
                                    : "bg-muted-foreground",
                                tone === "attention" && "bg-danger",
                                latest && "ring-3 ring-foreground/10",
                            )}
                        />
                        <div className="min-w-0 space-y-0.5">
                            <p className="text-sm leading-5 font-medium">{label}</p>
                            {at && (
                                <time dateTime={at} className="block text-xs text-muted-foreground">
                                    {date(at)}
                                </time>
                            )}
                            {detail && <p className="text-sm text-muted-foreground">{detail}</p>}
                        </div>
                    </li>
                );
            })}
        </ol>
    );
}

export function TransactionDisputeStatus({ row }: { row: AccountTransaction }) {
    const { t, amount } = useRecordFormat();
    const dispute = row.dispute;
    const purchase = row.card && row.type === "CARD_TRANSACTION" && row.direction === "DEBIT";
    if (!dispute && !purchase) return null;
    return (
        <section
            className="space-y-5 rounded-lg border bg-card p-5"
            aria-label={t("disputes.heading")}
        >
            <header className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                <h2 className="font-semibold">{t("disputes.heading")}</h2>
                {dispute && (
                    <div className="flex flex-wrap items-baseline gap-x-2">
                        <span className="text-xs text-muted-foreground">
                            {t("disputes.disputedAmount")}
                        </span>
                        <span className="font-semibold tabular-nums">{amount(dispute)}</span>
                    </div>
                )}
            </header>
            {dispute && <DisputeTimeline dispute={dispute} />}
            {purchase && (
                <a
                    className="inline-block text-sm font-medium text-brand-leaf underline underline-offset-2"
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
