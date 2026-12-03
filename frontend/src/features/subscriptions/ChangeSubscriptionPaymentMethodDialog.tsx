import { useState } from "react";
import { Link } from "react-router-dom";
import {
    paymentMethodDetail,
    paymentMethodLabel,
} from "@/features/paymentMethods/paymentMethodLabel";
import { usePaymentMethodsQuery } from "@/features/paymentMethods/paymentMethodsApi";
import { getApiError } from "@/shared/api/apiError";
import { useI18n } from "@/shared/i18n/useI18n";
import { Button } from "@/shared/ui/button";
import { Dialog } from "@/shared/ui/dialog";
import { useChangeSubscriptionPaymentMethodMutation } from "./subscriptionsApi";

const subscriptionPaymentMethodTypes = new Set(["card", "link", "amazon_pay"]);

export function ChangeSubscriptionPaymentMethodDialog({
    accountId,
    subscriptionId,
    currentMethodId,
    onClose,
    onSaved,
}: {
    accountId: string;
    subscriptionId: string;
    currentMethodId?: string;
    onClose: () => void;
    onSaved: () => void;
}) {
    const { t, locale } = useI18n();
    const methods = usePaymentMethodsQuery(undefined, { refetchOnMountOrArgChange: true });
    const [changeMethod, change] = useChangeSubscriptionPaymentMethodMutation();
    const [selectedId, setSelectedId] = useState("");
    const availableMethods =
        methods.currentData?.filter(
            (method) =>
                method.id !== currentMethodId && subscriptionPaymentMethodTypes.has(method.type),
        ) ?? [];
    const validSelection = availableMethods.some((method) => method.id === selectedId);

    async function save() {
        if (!validSelection || change.isLoading || methods.isFetching || methods.isError) return;
        const result = await changeMethod({
            accountId,
            subscriptionId,
            paymentMethodId: selectedId,
        });
        if ("data" in result) onSaved();
        if (getApiError(result.error, t).status === 404) void methods.refetch();
    }

    return (
        <Dialog
            title={t("subscriptions.changeMethod")}
            description={t("subscriptions.changeMethodDescription")}
            onClose={() => {
                if (!change.isLoading) onClose();
            }}
        >
            <form
                className="mt-4 space-y-4"
                onSubmit={(event) => {
                    event.preventDefault();
                    void save();
                }}
            >
                {methods.isLoading ? (
                    <p role="status" className="text-sm text-muted-foreground">
                        {t("billing.loading")}
                    </p>
                ) : methods.isError ? (
                    <div className="flex flex-wrap items-center gap-3">
                        <p role="alert" className="text-sm text-danger">
                            {t("billing.loadError")}
                        </p>
                        <Button
                            type="button"
                            variant="secondary"
                            size="small"
                            onClick={() => void methods.refetch()}
                        >
                            {t("accounts.retry")}
                        </Button>
                    </div>
                ) : availableMethods.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                        {t("subscriptions.noReplacementMethod")}
                    </p>
                ) : (
                    <label className="grid gap-2 text-sm font-medium">
                        {t("subscriptions.chooseMethod")}
                        <select
                            className="min-h-10 rounded-md border border-border bg-card px-3 focus-visible:outline-ring"
                            value={validSelection ? selectedId : ""}
                            onChange={(event) => setSelectedId(event.target.value)}
                            disabled={change.isLoading}
                        >
                            <option value="" disabled>
                                {t("subscriptions.selectMethod")}
                            </option>
                            {availableMethods.map((method) => {
                                const detail = paymentMethodDetail(method, t, locale);
                                return (
                                    <option key={method.id} value={method.id}>
                                        {paymentMethodLabel(method, t)}
                                        {detail && ` · ${detail}`}
                                    </option>
                                );
                            })}
                        </select>
                    </label>
                )}
                {change.error && (
                    <p role="alert" className="text-sm text-danger">
                        {getApiError(change.error, t).message}
                    </p>
                )}
                <Link
                    to="/app/settings?tab=billing"
                    state={{ from: `/app/accounts/${accountId}/subscription` }}
                    className="inline-flex text-sm font-medium text-brand-leaf underline"
                >
                    {t("subscriptions.openBillingSettings")}
                </Link>
                <div className="flex flex-wrap justify-end gap-3">
                    <Button
                        type="button"
                        variant="secondary"
                        onClick={onClose}
                        disabled={change.isLoading}
                    >
                        {t("subscriptions.close")}
                    </Button>
                    <Button
                        type="submit"
                        disabled={
                            !validSelection ||
                            methods.isFetching ||
                            methods.isError ||
                            change.isLoading
                        }
                    >
                        {t(
                            change.isLoading
                                ? "subscriptions.savingMethod"
                                : "subscriptions.saveMethod",
                        )}
                    </Button>
                </div>
            </form>
        </Dialog>
    );
}
