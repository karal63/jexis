import { Copy, MapPin, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useNotify } from "@/shared/lib/notifications";
import { cn } from "@/shared/lib/utils";
import { useRecordFormat } from "./recordFormat";

export function PaymentBadge({
    icon: Icon,
    tone,
    children,
}: {
    icon: LucideIcon;
    tone: "success" | "pending" | "danger" | "neutral";
    children: ReactNode;
}) {
    return (
        <span
            className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-xs font-semibold",
                tone === "success" &&
                    "bg-emerald-500/10 text-emerald-700 [[data-theme=dark]_&]:text-emerald-300",
                tone === "pending" &&
                    "bg-amber-500/10 text-amber-800 [[data-theme=dark]_&]:text-amber-300",
                tone === "danger" && "bg-danger-bg text-danger",
            )}
        >
            <Icon size={14} aria-hidden="true" />
            {children}
        </span>
    );
}

export function PaymentReceipt({
    kind,
    row,
    summary,
    badge,
    icon: Icon,
    heading,
    total,
    credit,
    children,
}: {
    kind: "transactions" | "authorizations";
    row: {
        id: string;
        createdAt: string;
        merchantCity: string | null;
        merchantCountry: string | null;
        merchantCategory: string | null;
    };
    summary: ReactNode;
    badge: ReactNode;
    icon: LucideIcon;
    heading: ReactNode;
    total: string;
    credit?: boolean;
    children: ReactNode;
}) {
    const { t, date } = useRecordFormat();
    const notify = useNotify();
    const location = [row.merchantCity, row.merchantCountry].filter(Boolean).join(", ");
    const category = row.merchantCategory?.trim().replaceAll("_", " ");

    async function copyId() {
        try {
            await navigator.clipboard.writeText(row.id);
            notify({ message: t(`${kind}.idCopied`), tone: "success" });
        } catch {
            notify({ message: t("settings.publicIdCopyFailed"), tone: "error" });
        }
    }

    return (
        <article className="@container/receipt overflow-hidden rounded-2xl border bg-card shadow-sm">
            <div className="flex items-start justify-between gap-2 px-5 pt-5 @md/receipt:items-center @md/receipt:px-7 @md/receipt:pt-6">
                {summary}
                {badge}
            </div>

            <header className="flex flex-col items-center px-5 py-8 text-center wrap-anywhere @md/receipt:py-10">
                <div className="mb-4 grid size-16 place-items-center rounded-full bg-brand-leaf/10 text-brand-leaf">
                    <Icon size={30} strokeWidth={1.7} aria-hidden="true" />
                </div>
                <div className="font-display text-2xl font-bold tracking-tight">{heading}</div>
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
                        credit && "text-brand-leaf",
                    )}
                >
                    <span className="sr-only">{t("team.amount")}</span>
                    {total}
                </p>
                {children}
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
                    <span className="text-muted-foreground">{t(`${kind}.id`)}</span>
                    <div className="flex min-w-0 items-center gap-1.5">
                        <code className="text-xs wrap-anywhere select-all">{row.id}</code>
                        <button
                            type="button"
                            onClick={copyId}
                            aria-label={t(`${kind}.copyId`)}
                            title={t(`${kind}.copyId`)}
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
