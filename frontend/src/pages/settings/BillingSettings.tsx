import { CreditCard, Wallet } from "lucide-react";
import { useState } from "react";
import {
    paymentMethodDetail,
    paymentMethodLabel,
} from "@/features/paymentMethods/paymentMethodLabel";
import {
    usePaymentMethodsQuery,
    useRemovePaymentMethodMutation,
    useStartPaymentMethodSetupMutation,
    type SavedPaymentMethod,
} from "@/features/paymentMethods/paymentMethodsApi";
import { getApiError } from "@/shared/api/apiError";
import { useI18n } from "@/shared/i18n/useI18n";
import { Button } from "@/shared/ui/button";
import { Dialog } from "@/shared/ui/dialog";

export function BillingSettings() {
    const { t, locale } = useI18n();
    const methods = usePaymentMethodsQuery(undefined, { refetchOnMountOrArgChange: true });
    const [startSetup, setup] = useStartPaymentMethodSetupMutation();
    const [removeMethod, removal] = useRemovePaymentMethodMutation();
    const [selected, setSelected] = useState<SavedPaymentMethod | null>(null);
    const [status, setStatus] = useState("");

    async function addMethod() {
        setStatus("");
        const result = await startSetup();
        if (result.data) window.location.assign(result.data);
    }

    function dismiss() {
        if (removal.isLoading) return;
        removal.reset();
        setSelected(null);
    }

    async function confirmRemoval() {
        if (!selected || removal.isLoading) return;
        const result = await removeMethod(selected.id);
        if ("data" in result || getApiError(result.error, t).status === 404) {
            setSelected(null);
            setStatus(t("billing.removed"));
        }
    }

    return (
        <section className="space-y-5">
            <header className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-xl font-bold">{t("billing.paymentMethods")}</h2>
                <Button onClick={() => void addMethod()} disabled={setup.isLoading}>
                    {t(setup.isLoading ? "billing.openingStripe" : "billing.addMethod")}
                </Button>
            </header>
            {setup.error && (
                <p role="alert" className="text-sm text-danger">
                    {getApiError(setup.error, t).message}
                </p>
            )}
            {status && (
                <p role="status" className="text-sm">
                    {status}
                </p>
            )}
            {methods.isLoading ? (
                <p role="status" className="text-sm text-muted-foreground">
                    {t("billing.loading")}
                </p>
            ) : methods.isError ? (
                <div className="flex flex-wrap items-center gap-3">
                    <p role="alert" className="text-sm text-danger">
                        {t("billing.loadError")}
                    </p>
                    <Button variant="secondary" size="small" onClick={() => void methods.refetch()}>
                        {t("accounts.retry")}
                    </Button>
                </div>
            ) : methods.data?.length ? (
                <ul className="divide-y rounded-xl border border-border">
                    {methods.data.map((method) => {
                        const Icon = method.type === "card" ? CreditCard : Wallet;
                        const label = paymentMethodLabel(method, t);
                        const detail = paymentMethodDetail(method, t, locale);
                        return (
                            <li
                                key={method.id}
                                className="flex flex-wrap items-center justify-between gap-3 p-4"
                            >
                                <div className="flex items-center gap-3">
                                    <Icon
                                        size={20}
                                        aria-hidden="true"
                                        className="text-muted-foreground"
                                    />
                                    <div>
                                        <p className="text-sm font-semibold">{label}</p>
                                        {detail && (
                                            <p className="text-xs text-muted-foreground">
                                                {detail}
                                            </p>
                                        )}
                                    </div>
                                </div>
                                <Button
                                    size="small"
                                    variant="secondary"
                                    aria-label={t("billing.removeNamed", { method: label })}
                                    aria-description={method.type === "card" ? undefined : detail}
                                    onClick={() => {
                                        removal.reset();
                                        setStatus("");
                                        setSelected(method);
                                    }}
                                >
                                    {t("billing.remove")}
                                </Button>
                            </li>
                        );
                    })}
                </ul>
            ) : (
                <p className="rounded-xl border border-border p-4 text-sm text-muted-foreground">
                    {t("billing.empty")}
                </p>
            )}
            {selected && (
                <Dialog
                    title={t("billing.removeTitle")}
                    description={t("billing.removeDescription", {
                        method: paymentMethodLabel(selected, t),
                    })}
                    onClose={dismiss}
                    alert
                >
                    {selected.type !== "card" && (
                        <p className="mt-2 text-sm text-muted-foreground">
                            {paymentMethodDetail(selected, t, locale)}
                        </p>
                    )}
                    {removal.error && (
                        <p role="alert" className="mt-4 text-sm text-danger">
                            {getApiError(removal.error, t).message}
                        </p>
                    )}
                    <div className="mt-6 flex justify-end gap-3">
                        <Button variant="secondary" onClick={dismiss} disabled={removal.isLoading}>
                            {t("subscriptions.close")}
                        </Button>
                        <Button
                            className="bg-destructive text-card hover:bg-destructive/85"
                            onClick={() => void confirmRemoval()}
                            disabled={removal.isLoading}
                        >
                            {t(removal.isLoading ? "billing.removing" : "billing.remove")}
                        </Button>
                    </div>
                </Dialog>
            )}
        </section>
    );
}
