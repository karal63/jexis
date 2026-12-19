import {
    ArrowDownLeft,
    ArrowUpRight,
    CircleCheck,
    CircleMinus,
    CircleX,
    Clock3,
    Landmark,
    ReceiptText,
    Store,
    Undo2,
} from "lucide-react";
import type { ComponentProps } from "react";
import { useI18n } from "@/shared/i18n/useI18n";
import { useRecordFormat, valueLabel } from "@/features/records/recordFormat";
import { PaymentBadge, PaymentReceipt } from "@/features/records/PaymentReceipt";
import { transactionTitle } from "./transactionLabels";
import type { AccountTransaction } from "./transactionsApi";

const statusBadges: Record<string, Pick<ComponentProps<typeof PaymentBadge>, "icon" | "tone">> = {
    COMPLETED: { icon: CircleCheck, tone: "success" },
    PROCESSING: { icon: Clock3, tone: "pending" },
    FAILED: { icon: CircleX, tone: "danger" },
    RETURNED: { icon: Undo2, tone: "neutral" },
    CANCELED: { icon: CircleMinus, tone: "neutral" },
};

export function TransactionStatusBadge({ status }: { status: string }) {
    const { t } = useI18n();
    const badge = statusBadges[status] ?? { icon: CircleMinus, tone: "neutral" };
    return <PaymentBadge {...badge}>{valueLabel(t, status)}</PaymentBadge>;
}

export function TransactionReceipt({ row }: { row: AccountTransaction }) {
    const { t, calendarDate, value, amount } = useRecordFormat();
    const { merchantName, merchantAmount, merchantCurrency, bankName, type, direction, status } =
        row;
    const Icon = merchantName?.trim()
        ? Store
        : bankName?.trim() || type.endsWith("_TRANSFER")
          ? Landmark
          : ReceiptText;
    const Direction = direction === "CREDIT" ? ArrowDownLeft : ArrowUpRight;
    const total = amount(row);
    const sameAmount =
        merchantAmount === row.amount &&
        merchantCurrency?.toLowerCase() === row.currency.toLowerCase();
    const original =
        merchantAmount != null && merchantCurrency && !sameAmount
            ? amount({ amount: merchantAmount, currency: merchantCurrency })
            : null;

    return (
        <PaymentReceipt
            kind="transactions"
            row={row}
            icon={Icon}
            heading={<h1>{transactionTitle(t, row)}</h1>}
            total={total}
            credit={direction === "CREDIT"}
            summary={
                <div className="flex flex-col gap-x-2 gap-y-0.5 text-sm font-medium @md/receipt:flex-row @md/receipt:items-center">
                    <span className="flex items-center gap-2">
                        <Direction size={16} aria-hidden="true" />
                        {value(direction)}
                    </span>
                    {(merchantName?.trim() || bankName?.trim()) && (
                        <>
                            <span
                                aria-hidden="true"
                                className="hidden text-muted-foreground @md/receipt:inline"
                            >
                                ·
                            </span>
                            <span className="text-muted-foreground">{value(type)}</span>
                        </>
                    )}
                </div>
            }
            badge={<TransactionStatusBadge status={status} />}
        >
            {original && (
                <p className="mt-2 flex flex-wrap justify-center gap-x-1.5 text-sm text-muted-foreground">
                    {t("transactions.merchantAmount")}
                    <span className="font-medium tabular-nums">{original}</span>
                </p>
            )}
            {row.status === "PROCESSING" && row.expectedArrivalDate && (
                <p className="mt-3 text-sm text-muted-foreground">
                    <span>{t("transactions.expectedArrival")}</span>{" "}
                    <time
                        className="font-semibold text-foreground"
                        dateTime={row.expectedArrivalDate}
                    >
                        {calendarDate(row.expectedArrivalDate)}
                    </time>
                </p>
            )}
        </PaymentReceipt>
    );
}
