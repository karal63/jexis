import { Copy, Eye, EyeOff, Landmark } from "lucide-react";
import { useEffect, useState } from "react";
import { useStore } from "react-redux";
import { useAppDispatch } from "@/app/hooks";
import { requestOutsideCache } from "@/shared/api/baseApi";
import { useI18n } from "@/shared/i18n/useI18n";
import { useNotify } from "@/shared/lib/notifications";
import { Button } from "@/shared/ui/button";
import { Dialog } from "@/shared/ui/dialog";
import { walletPath, type Wallet } from "./walletsApi";

type DepositDetails =
    | { status: "PENDING" | "UNAVAILABLE" }
    | {
          status: "ACTIVE";
          testMode: boolean;
          currency: string;
          accountHolderName: string;
          bankName: string;
          accountNumber: string;
          routingNumber: string;
          supportedNetworks: ("ach" | "us_domestic_wire")[];
      };

export function WalletDepositDialog({
    accountId,
    wallet,
    onClose,
    onHistory,
}: {
    accountId: string;
    wallet: Wallet;
    onClose: () => void;
    onHistory: () => void;
}) {
    const { t } = useI18n();
    const dispatch = useAppDispatch();
    const { getState } = useStore();
    const [result, setResult] = useState<DepositDetails | { status: "LOADING" | "ERROR" }>({
        status: "LOADING",
    });
    const [attempt, setAttempt] = useState(0);
    const path = walletPath({ accountId, walletId: wallet.id });

    useEffect(() => {
        const controller = new AbortController();
        void requestOutsideCache<DepositDetails>(
            { url: `${path}/deposit-details`, cache: "no-store" },
            { dispatch, getState },
            controller,
        ).then(
            (data) => {
                if (!controller.signal.aborted) setResult(data);
            },
            () => {
                if (!controller.signal.aborted) setResult({ status: "ERROR" });
            },
        );
        return () => controller.abort();
    }, [dispatch, getState, path, attempt]);

    return (
        <Dialog
            title={t("wallets.action.deposit")}
            description={t("wallets.deposit.description", { name: wallet.name })}
            onClose={onClose}
        >
            <div className="mt-4 max-h-[60dvh] space-y-4 overflow-y-auto p-0.5 text-sm">
                {result.status === "ACTIVE" ? (
                    <BankInstructions details={result} />
                ) : result.status === "LOADING" ? (
                    <p role="status">{t("route.loading")}</p>
                ) : (
                    <div className="space-y-3 rounded-lg bg-muted p-4">
                        <p role={result.status === "ERROR" ? "alert" : "status"}>
                            {t(
                                result.status === "PENDING"
                                    ? "wallets.deposit.pending"
                                    : result.status === "UNAVAILABLE"
                                      ? "wallets.deposit.unavailable"
                                      : "wallets.deposit.error",
                            )}
                        </p>
                        <Button
                            size="small"
                            variant="secondary"
                            onClick={() => {
                                setResult({ status: "LOADING" });
                                setAttempt(attempt + 1);
                            }}
                        >
                            {t("accounts.retry")}
                        </Button>
                    </div>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <Button size="small" variant="secondary" onClick={onHistory}>
                        {t("wallets.deposit.history")}
                    </Button>
                    <Button size="small" onClick={onClose}>
                        {t("wallets.withdraw.close")}
                    </Button>
                </div>
            </div>
        </Dialog>
    );
}

function BankInstructions({ details }: { details: Extract<DepositDetails, { status: "ACTIVE" }> }) {
    const { t } = useI18n();
    const notify = useNotify();
    const [visible, setVisible] = useState(false);
    const VisibilityIcon = visible ? EyeOff : Eye;
    const fields = [
        { label: t("wallets.deposit.holder"), value: details.accountHolderName },
        { label: t("wallets.deposit.bank"), value: details.bankName },
        { label: t("wallets.deposit.routing"), value: details.routingNumber },
        { label: t("wallets.deposit.number"), value: details.accountNumber, secret: true },
    ];

    async function copy(value: string) {
        try {
            await navigator.clipboard.writeText(value);
            notify({ tone: "success", message: t("wallets.deposit.copied") });
        } catch {
            notify({ tone: "error", message: t("cardholders.copyFailed") });
        }
    }

    return (
        <>
            {details.testMode && (
                <p className="rounded-md bg-muted px-3 py-2 font-semibold" role="status">
                    {t("wallets.deposit.test")}
                </p>
            )}
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                <Landmark size={16} aria-hidden="true" />
                {details.currency}
                {details.supportedNetworks.map((network) => (
                    <span
                        key={network}
                        className="rounded-full bg-brand-leaf/10 px-2.5 py-1 text-brand-leaf"
                    >
                        {t(network === "ach" ? "team.value.ach" : "team.value.domestic_wire")}
                    </span>
                ))}
            </div>
            <dl className="divide-y rounded-xl border px-3">
                {fields.map(({ label, value, secret }) => (
                    <div
                        key={label}
                        className="grid grid-cols-[1fr_auto] items-center gap-x-2 py-2.5"
                    >
                        <dt className="text-xs text-muted-foreground">{label}</dt>
                        <dd className="col-start-1 font-semibold tabular-nums wrap-anywhere select-all">
                            {secret && !visible ? `•••• ${value.slice(-4)}` : value}
                        </dd>
                        <dd className="col-start-2 row-span-2 row-start-1 flex">
                            {secret && (
                                <Button
                                    size="small"
                                    variant="secondary"
                                    className="border-0 px-2.5"
                                    aria-label={t(
                                        visible ? "wallets.deposit.hide" : "wallets.deposit.reveal",
                                    )}
                                    onClick={() => setVisible(!visible)}
                                >
                                    <VisibilityIcon size={16} aria-hidden="true" />
                                </Button>
                            )}
                            <Button
                                size="small"
                                variant="secondary"
                                className="border-0 px-2.5"
                                aria-label={t("wallets.deposit.copy", { label })}
                                onClick={() => void copy(value)}
                            >
                                <Copy size={16} aria-hidden="true" />
                            </Button>
                        </dd>
                    </div>
                ))}
            </dl>
            <p className="text-xs leading-5 text-muted-foreground">{t("wallets.deposit.note")}</p>
        </>
    );
}
