import { useState } from "react";
import { useRecordFormat } from "@/features/records/recordFormat";
import { Button } from "@/shared/ui/button";
import { listFieldClass } from "@/shared/ui/server-list";
import { useAdminAccess, useAdminRead } from "../access";
import { ReadState } from "../company";
import { panel, useBillingAction } from "./BillingAction";
import { LimitPreview } from "./LimitPreview";
import type { Rate, Subscription } from "./Records";

type Assignment = { entitlement: { key: string }; value: string };
function ScheduledLimits({ planId, sub }: { planId: string; sub: Subscription }) {
    const plan = useAdminRead<Assignment[]>("/admin/plans/" + planId + "/entitlements");
    const overrides = useAdminRead<Assignment[]>(
        "/admin/subscriptions/" + sub.id + "/entitlements",
    );
    if (!plan.currentData) return <ReadState {...plan} />;
    if (!overrides.currentData) return <ReadState {...overrides} />;
    return (
        <LimitPreview
            accountId={sub.accountId}
            values={Object.fromEntries(
                [...plan.currentData, ...overrides.currentData].map((a) => [
                    a.entitlement.key,
                    a.value,
                ]),
            )}
        />
    );
}

export function Schedule({
    sub,
    target,
    refresh,
}: {
    sub: Subscription;
    target: string;
    refresh: () => void;
}) {
    const { can } = useAdminAccess();
    const { t, date, amount } = useRecordFormat();
    const { review, dialog, busy } = useBillingAction(refresh);
    const [price, setPrice] = useState("");
    const path = `/admin/accounts/${sub.accountId}/subscriptions/${sub.id}`;
    const result = useAdminRead<Rate[]>(path + "/options");
    const options = result.currentData;
    if (!options) return <ReadState {...result} />;
    const selected = options.find((p) => p.priceId === price);
    const label = (p: Rate) =>
        p.plan + " · " + amount(p) + " · " + p.intervalCount + " × " + t(`admin.${p.cadence}`);
    const end = date(sub.periodEnd + "Z");
    const operation = sub.cancelAtPeriodEnd ? "RENEW" : sub.stripeScheduleId ? "RELEASE" : null;
    function ask(action: "SCHEDULE" | "RELEASE" | "CANCEL" | "RENEW") {
        review({
            title: t(`billing.${action}`),
            target,
            url: path + "/schedule",
            method: "POST",
            body: {
                operation: action,
                priceId: sub.priceId,
                updatedAt: sub.updatedAt,
                scheduleId: sub.stripeScheduleId,
                periodEnd: sub.periodEnd,
                nextPriceId: action === "SCHEDULE" ? selected?.priceId : null,
            },
            impact: (
                <>
                    <p>{t(`billing.${action}.impact`, { date: end })}</p>
                    {action === "SCHEDULE" && selected && (
                        <p>
                            {label(sub)} → {label(selected)}
                        </p>
                    )}
                    {action === "RELEASE" && (
                        <p>
                            {sub.scheduledPlan} · {sub.stripeScheduleId}
                        </p>
                    )}
                </>
            ),
        });
    }
    return (
        <section className={panel}>
            <h2 className="text-base font-semibold">{t("billing.scheduleTitle")}</h2>
            {operation ? (
                <Button variant="secondary" disabled={busy} onClick={() => ask(operation)}>
                    {t(`billing.${operation}`)}
                </Button>
            ) : (
                <>
                    <p>{t("billing.scheduleHelp", { date: end })}</p>
                    {options.length > 0 && (
                        <label className="grid gap-1">
                            {t("billing.next")}
                            <select
                                className={listFieldClass}
                                value={price}
                                onChange={(event) => setPrice(event.target.value)}
                            >
                                <option value="">{t("billing.choose")}</option>
                                {options.map((o) => (
                                    <option key={o.priceId} value={o.priceId}>
                                        {label(o)}
                                    </option>
                                ))}
                            </select>
                        </label>
                    )}
                    {selected && can("admin.entitlements.read") && can("admin.companies.read") && (
                        <ScheduledLimits sub={sub} planId={selected.planId} />
                    )}
                    <div className="flex flex-wrap gap-3">
                        {options.length > 0 && (
                            <Button disabled={busy || !selected} onClick={() => ask("SCHEDULE")}>
                                {t("billing.SCHEDULE")}
                            </Button>
                        )}
                        <Button variant="secondary" disabled={busy} onClick={() => ask("CANCEL")}>
                            {t("billing.CANCEL")}
                        </Button>
                    </div>
                </>
            )}
            {dialog}
        </section>
    );
}
