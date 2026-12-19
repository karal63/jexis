import {
    ArrowDownLeft,
    ArrowUpRight,
    CalendarDays,
    Clock3,
    Copy,
    Eye,
    EyeOff,
    Fingerprint,
} from "lucide-react";
import { useState } from "react";
import { useRecordFormat } from "@/features/records/recordFormat";
import { useI18n } from "@/shared/i18n/useI18n";
import { useNotify } from "@/shared/lib/notifications";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import landscape from "./landscape.svg";
import { formatWalletBalance } from "./walletBalance";
import type { Wallet } from "./walletsApi";

type WalletOverviewProps = { wallet: Wallet; onDeposit?: () => void; onWithdraw?: () => void };

function BalancePanel({ wallet, onWithdraw, onDeposit }: WalletOverviewProps) {
    const { t, locale } = useI18n();
    const [hidden, setHidden] = useState(false);
    const VisibilityIcon = hidden ? EyeOff : Eye;
    const currency = wallet.currency.toUpperCase();
    const formatted = formatWalletBalance(wallet, locale);
    const balance = hidden ? "••••••" : formatted.replace(currency, "").trim();

    return (
        <div className="@container/balance relative isolate flex min-h-44 min-w-0 flex-col justify-center gap-6 overflow-hidden rounded-2xl bg-[#163e30] p-5 text-white shadow-md ring-1 ring-white/10 ring-inset @sm:p-7">
            <img
                src={landscape}
                alt=""
                className={cn(
                    "absolute inset-0 -z-10 size-full object-cover object-[80%_center] mask-[linear-gradient(to_right,transparent_12%,#000_85%)]",
                    balance.length > 10 && "opacity-40",
                )}
            />
            <div>
                <div className="flex items-center gap-1">
                    <h2 className="text-sm font-medium text-white/90">{t("wallets.balance")}</h2>
                    <button
                        type="button"
                        aria-label={t(hidden ? "wallets.showBalance" : "wallets.hideBalance")}
                        onClick={() => setHidden(!hidden)}
                        className="-my-2 grid size-9 cursor-pointer place-items-center rounded-full text-white/80 hover:bg-white/10 hover:text-white focus-visible:outline-white"
                    >
                        <VisibilityIcon size={17} aria-hidden="true" />
                    </button>
                </div>
                <div className="mt-2 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                    <span
                        className={cn(
                            "font-display leading-tight font-bold tracking-tight wrap-anywhere tabular-nums",
                            balance.length > 15
                                ? "text-[clamp(1rem,6.25cqi,1.875rem)]"
                                : balance.length > 10
                                  ? "text-[clamp(1.25rem,8cqi,2.25rem)]"
                                  : "text-[clamp(1.875rem,10cqi,2.875rem)]",
                        )}
                    >
                        {balance}
                    </span>
                    <span className="text-sm font-semibold tracking-wide text-white/85">
                        <span className="sr-only">{t("team.currency")} </span>
                        {currency}
                    </span>
                </div>
            </div>
            {(onDeposit || onWithdraw) && (
                <div className="flex flex-wrap gap-2">
                    {onDeposit && (
                        <Button
                            size="small"
                            className="min-h-10 bg-[#c7ed9e] text-sm text-[#143723] hover:bg-[#daf7bb] focus-visible:ring-white"
                            onClick={onDeposit}
                        >
                            <ArrowDownLeft size={17} aria-hidden="true" />
                            {t("wallets.action.deposit")}
                        </Button>
                    )}
                    {onWithdraw && (
                        <Button
                            size="small"
                            className="min-h-10 border border-white/40 bg-black/20 text-sm text-white hover:bg-black/35 focus-visible:ring-white"
                            onClick={onWithdraw}
                        >
                            <ArrowUpRight size={17} aria-hidden="true" />
                            {t("wallets.action.withdraw")}
                        </Button>
                    )}
                </div>
            )}
        </div>
    );
}

export function WalletOverview({ wallet, onWithdraw, onDeposit }: WalletOverviewProps) {
    const { t, date } = useRecordFormat();
    const notify = useNotify();

    async function copyId() {
        try {
            await navigator.clipboard.writeText(wallet.id);
            notify({ tone: "success", message: t("wallets.idCopied") });
        } catch {
            notify({ tone: "error", message: t("settings.publicIdCopyFailed") });
        }
    }

    const details = [
        {
            label: t("wallets.id"),
            icon: Fingerprint,
            value: (
                <div className="flex min-w-0 items-center gap-1">
                    <code
                        title={wallet.id}
                        className="text-xs text-balance wrap-anywhere select-all"
                    >
                        {wallet.id}
                    </code>
                    <button
                        type="button"
                        title={t("wallets.copyId")}
                        aria-label={t("wallets.copyId")}
                        onClick={copyId}
                        className="-my-2 grid size-9 shrink-0 cursor-pointer place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-ring"
                    >
                        <Copy size={15} aria-hidden="true" />
                    </button>
                </div>
            ),
        },
        {
            label: t("team.createdAt"),
            icon: CalendarDays,
            value: <time dateTime={wallet.createdAt}>{date(wallet.createdAt)}</time>,
        },
        {
            label: t("wallets.updatedAt"),
            icon: Clock3,
            value: <time dateTime={wallet.updatedAt}>{date(wallet.updatedAt)}</time>,
        },
    ];

    return (
        <div className="grid items-stretch gap-6 py-1 @2xl:grid-cols-2 @2xl:gap-8 @4xl:gap-12">
            <BalancePanel wallet={wallet} onWithdraw={onWithdraw} onDeposit={onDeposit} />
            <div className="min-w-0 self-center">
                <h2 className="mb-2 font-display text-lg font-bold tracking-tight">
                    {t("wallets.details")}
                </h2>
                <dl className="divide-y text-sm">
                    {details.map(({ label, icon: Icon, value }) => (
                        <div key={label} className="flex items-center justify-between gap-3 py-3.5">
                            <dt className="flex shrink-0 items-center gap-2 text-muted-foreground">
                                <Icon size={16} aria-hidden="true" />
                                {label}
                            </dt>
                            <dd className="min-w-0 text-right font-medium">{value}</dd>
                        </div>
                    ))}
                </dl>
            </div>
        </div>
    );
}
