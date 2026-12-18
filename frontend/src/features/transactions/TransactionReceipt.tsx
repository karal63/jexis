import {
    ArrowDownLeft,
    ArrowUpRight,
    CircleCheck,
    CircleMinus,
    CircleX,
    Clock3,
    Copy,
    Landmark,
    MapPin,
    ReceiptText,
    Store,
    Undo2,
} from "lucide-react";
import { useRecordFormat, valueLabel } from "@/features/records/recordFormat";
import { useI18n } from "@/shared/i18n/useI18n";
import { useNotify } from "@/shared/lib/notifications";
import { cn } from "@/shared/lib/utils";
import { transactionTitle } from "./transactionLabels";
import type { AccountTransaction } from "./transactionsApi";

function TransactionStatus({ status }: { status: string }) {
    const { t } = useI18n();
    const Icon =
        {
            COMPLETED: CircleCheck,
            PROCESSING: Clock3,
            FAILED: CircleX,
            RETURNED: Undo2,
            CANCELED: CircleMinus,
        }[status] ?? CircleMinus;
    return (
        <span
            className={cn(
                "inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-xs font-semibold",
                status === "COMPLETED" &&
                    "bg-emerald-500/10 text-emerald-700 [[data-theme=dark]_&]:text-emerald-300",
                status === "PROCESSING" &&
                    "bg-amber-500/10 text-amber-800 [[data-theme=dark]_&]:text-amber-300",
                status === "FAILED" && "bg-danger-bg text-danger",
            )}
        >
            <Icon size={14} aria-hidden="true" />
            {valueLabel(t, status)}
        </span>
    );
}

export function TransactionReceipt({ row }: { row: AccountTransaction }) {
    const { t, date, calendarDate, value, amount } = useRecordFormat();
    const notify = useNotify();
    const { merchantName, merchantAmount, merchantCurrency, bankName, type, direction } = row;
    const Icon = merchantName?.trim()
        ? Store
        : bankName?.trim() || type.endsWith("_TRANSFER")
          ? Landmark
          : ReceiptText;
    const Direction = direction === "CREDIT" ? ArrowDownLeft : ArrowUpRight;
    const location = [row.merchantCity, row.merchantCountry].filter(Boolean).join(", ");
    const category = row.merchantCategory?.trim().replaceAll("_", " ");
    const total = amount(row);
    const sameAmount =
        merchantAmount === row.amount &&
        merchantCurrency?.toLowerCase() === row.currency.toLowerCase();
    const original =
        merchantAmount != null && merchantCurrency && !sameAmount
            ? amount({ amount: merchantAmount, currency: merchantCurrency })
            : null;

    async function copyId() {
        try {
            await navigator.clipboard.writeText(row.id);
            notify({ message: t("transactions.idCopied"), tone: "success" });
        } catch {
            notify({ message: t("settings.publicIdCopyFailed"), tone: "error" });
        }
    }

    return (
        <article className="@container/receipt overflow-hidden rounded-2xl border bg-card shadow-sm">
            <div className="flex items-start justify-between gap-2 px-5 pt-5 @md/receipt:items-center @md/receipt:px-7 @md/receipt:pt-6">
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
                <TransactionStatus status={row.status} />
            </div>

            <header className="flex flex-col items-center px-5 py-8 text-center wrap-anywhere @md/receipt:py-10">
                <div className="mb-4 grid size-16 place-items-center rounded-full bg-brand-leaf/10 text-brand-leaf">
                    <Icon size={30} strokeWidth={1.7} aria-hidden="true" />
                </div>
                <h1 className="font-display text-2xl font-bold tracking-tight">
                    {transactionTitle(t, row)}
                </h1>
                {(category || location) && (
                    <div className="mt-1.5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                        {category && <span className="first-letter:uppercase">{category}</span>}
                        {location && (
                            <span className="inline-flex items-center gap-1">
                                <MapPin size={14} aria-hidden="true" className="shrink-0" />
                                {location}
                            </span>
                        )}
                    </div>
                )}
                <p
                    className={cn(
                        "mt-6 font-display font-bold tracking-tight tabular-nums",
                        total.length > 16
                            ? "text-[clamp(1rem,5.75cqi,2rem)]"
                            : total.length > 10
                              ? "text-[clamp(1.5rem,8.5cqi,2.5rem)]"
                              : "text-4xl @md/receipt:text-5xl",
                        direction === "CREDIT" && "text-brand-leaf",
                    )}
                >
                    <span className="sr-only">{t("team.amount")}</span>
                    {total}
                </p>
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
            </header>

            <div aria-hidden="true" className="flex items-center overflow-hidden">
                <span className="-ml-2.5 size-5 rounded-full border bg-background" />
                <span className="flex-1 border-t border-dashed" />
                <span className="-mr-2.5 size-5 rounded-full border bg-background" />
            </div>
            <footer className="space-y-3 px-5 pt-3 pb-5 text-sm @md/receipt:px-7 @md/receipt:pb-6">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                    <span className="text-muted-foreground">{t("team.createdAt")}</span>
                    <time className="font-medium" dateTime={row.createdAt}>
                        {date(row.createdAt)}
                    </time>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <span className="text-muted-foreground">{t("transactions.id")}</span>
                    <div className="flex min-w-0 items-center gap-1.5">
                        <code className="text-xs wrap-anywhere select-all">{row.id}</code>
                        <button
                            type="button"
                            onClick={copyId}
                            aria-label={t("transactions.copyId")}
                            title={t("transactions.copyId")}
                            className="-my-1 -mr-1.5 grid size-8 shrink-0 cursor-pointer place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                        >
                            <Copy size={15} aria-hidden="true" />
                        </button>
                    </div>
                </div>
            </footer>
        </article>
    );
}
