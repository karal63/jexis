import {
    Check,
    CircleAlert,
    Clock3,
    FileText,
    Mail,
    Send,
    ShieldAlert,
    Wallet,
    type LucideIcon,
} from "lucide-react";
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
    icon: LucideIcon;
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
        milestones.push({ icon: FileText, label: t("disputes.reportReceived"), at: reportedAt });
    } else if (openedAt) {
        milestones.push({ icon: FileText, label: t("disputes.opened"), at: openedAt });
    }

    if (status === "UNDER_REVIEW" || status === "WON" || status === "LOST") {
        milestones.push({
            icon: Send,
            label: t("disputes.submittedToStripe"),
            detail: status === "UNDER_REVIEW" ? value(status) : undefined,
        });
    }

    if (status !== "UNDER_REVIEW") {
        const errorKey = dispute.errorCode && errors[dispute.errorCode as keyof typeof errors];
        const needsAttention =
            errorKey ||
            [
                "LOST",
                "EXPIRED",
                "SUBMISSION_FAILED",
                "NEEDS_RESPONSE",
                "WARNING_NEEDS_RESPONSE",
            ].includes(status);
        milestones.push({
            icon: status === "WON" ? Check : needsAttention ? CircleAlert : Clock3,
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
            tone: status === "WON" ? "success" : needsAttention ? "attention" : undefined,
        });
    }

    if (fundsStatus) {
        const funds: Milestone = {
            icon: Wallet,
            label: value(fundsStatus),
            at: fundsChangedAt,
            tone: fundsStatus === "REINSTATED" ? "success" : "attention",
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
            {milestones.map(({ icon: Icon, label, at, detail, tone }) => (
                <li
                    key={label}
                    className="relative grid grid-cols-[2rem_minmax(0,1fr)] items-start gap-3 pb-5 before:absolute before:top-8 before:bottom-0 before:left-4 before:w-px before:bg-border last:pb-0 last:before:hidden"
                >
                    <span
                        aria-hidden="true"
                        className={cn(
                            "grid size-8 place-items-center rounded-full bg-accent text-muted-foreground",
                            tone === "success" && "bg-brand-leaf/10 text-brand-leaf",
                            tone === "attention" && "bg-danger-bg text-danger",
                        )}
                    >
                        <Icon size={16} />
                    </span>
                    <div className="min-w-0 space-y-0.5 self-center">
                        <p className="text-sm leading-5 font-medium">{label}</p>
                        {at && (
                            <time dateTime={at} className="block text-xs text-muted-foreground">
                                {date(at)}
                            </time>
                        )}
                        {detail && <p className="text-sm text-muted-foreground">{detail}</p>}
                    </div>
                </li>
            ))}
        </ol>
    );
}

export function TransactionDisputeStatus({
    accountId,
    row,
}: {
    accountId: string;
    row: AccountTransaction;
}) {
    const { t, amount } = useRecordFormat();
    const [reporting, setReporting] = useState(false);
    const dispute = row.dispute;
    const purchase = row.card && row.type === "CARD_TRANSACTION" && row.direction === "DEBIT";
    if (!dispute && !purchase) return null;
    const canReport =
        purchase &&
        row.status === "COMPLETED" &&
        (!dispute ||
            (dispute.reason === "fraudulent" &&
                ["NEEDS_RESPONSE", "WARNING_NEEDS_RESPONSE", "SUBMISSION_FAILED"].includes(
                    dispute.status,
                )));
    const heading = t(dispute ? "disputes.heading" : "disputes.help");

    return (
        <section className="space-y-5 pt-6" aria-label={heading}>
            <h2 className="font-display text-lg font-bold tracking-tight">{heading}</h2>
            {dispute && (
                <>
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                        <span className="text-sm text-muted-foreground">
                            {t("disputes.disputedAmount")}
                        </span>
                        <span className="font-semibold wrap-anywhere tabular-nums">
                            {amount(dispute)}
                        </span>
                    </div>
                    <DisputeTimeline dispute={dispute} />
                </>
            )}
            {canReport && (
                <Button
                    variant="secondary"
                    className="w-full cursor-pointer bg-card px-3 py-2"
                    onClick={() => setReporting(true)}
                >
                    <ShieldAlert className="shrink-0" size={17} aria-hidden="true" />
                    {t("disputes.report")}
                </Button>
            )}
            {purchase && (
                <a
                    className="flex items-center gap-2 text-sm font-medium text-brand-leaf underline-offset-4 hover:underline"
                    href="mailto:hello@jexis.com"
                >
                    <Mail className="shrink-0" size={16} aria-hidden="true" />
                    {t("disputes.contact")}
                </a>
            )}
            {reporting && (
                <ReportUnauthorizedDialog
                    accountId={accountId}
                    row={row}
                    onClose={() => setReporting(false)}
                />
            )}
        </section>
    );
}

function ReportUnauthorizedDialog({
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
