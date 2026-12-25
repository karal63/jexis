import { useState, type FormEvent } from "react";
import { ArrowRight, Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { useI18n } from "@/shared/i18n/useI18n";
import { Button } from "@/shared/ui/button";
import { Dialog } from "@/shared/ui/dialog";
import { listFieldClass } from "@/shared/ui/server-list";
import { useAdminAccess, useAdminRead } from "../access";
import { ActionHistory } from "../AdminActions";
import { ReadState } from "../company";
import { linkStyle, secondaryStyle } from "../companyInfo";
import { Assignments } from "./Assignments";
import { panel, useBillingAction } from "./BillingAction";
import { usePriceFormat, type Plan, type Price, type PriceDraft } from "./plan";

type PlanProps = { plan: Plan; refresh: () => void };

function Prices({ plan, refresh }: PlanProps) {
    const { t, priceLabel } = usePriceFormat();
    const { can } = useAdminAccess();
    const { review, busy, dialog } = useBillingAction(refresh);
    const [adding, setAdding] = useState(false);
    const path = "/admin/plans/" + plan.id;
    const result = useAdminRead<Price[]>(path + "/prices");
    const write =
        can("admin.plans.write") &&
        plan.code !== "free" &&
        plan.code.toLowerCase() !== "enterprise";
    const rows = result.currentData;
    if (!rows) return <ReadState {...result} />;
    return (
        <section className={panel}>
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-base font-semibold">{t("billing.prices")}</h2>
                {write && (
                    <Button
                        size="small"
                        variant="secondary"
                        disabled={busy}
                        onClick={() => setAdding(true)}
                    >
                        <Plus size={15} aria-hidden="true" />
                        {t("billing.addPrice")}
                    </Button>
                )}
            </div>
            {!rows.length && (
                <p className="text-muted-foreground">
                    {t(
                        plan.code.toLowerCase() === "enterprise"
                            ? "subscriptions.customPrice"
                            : "billing.noPrices",
                    )}
                </p>
            )}
            {rows.map((p) => {
                const primary = plan.defaultPrice?.id === p.id;
                const target = plan.name + " · " + priceLabel(p) + " · " + p.id;
                return (
                    <div
                        key={p.id}
                        className="flex flex-wrap items-center justify-between gap-3 border-t pt-3"
                    >
                        <div>
                            <strong>{priceLabel(p)}</strong>
                            <span
                                className={
                                    primary
                                        ? "ml-2 rounded-full bg-brand-leaf/10 px-2 py-1 text-xs font-medium text-brand-leaf"
                                        : "ml-2 text-xs text-muted-foreground"
                                }
                            >
                                {t(
                                    primary
                                        ? "billing.default"
                                        : p.active
                                          ? "billing.active"
                                          : "billing.inactive",
                                )}
                            </span>
                            <span className={secondaryStyle}>{p.stripePriceId ?? p.id}</span>
                        </div>
                        {write && !primary && p.stripePriceId && (
                            <div className="flex flex-wrap gap-2">
                                {p.active && (
                                    <Button
                                        size="small"
                                        disabled={busy}
                                        variant="secondary"
                                        onClick={() =>
                                            review({
                                                url: path + "/set-default-price",
                                                method: "PATCH",
                                                body: { priceId: p.id },
                                                title: t("billing.setDefault"),
                                                target,
                                                impact: t("billing.priceImpact"),
                                            })
                                        }
                                    >
                                        {t("billing.setDefault")}
                                    </Button>
                                )}
                                <Button
                                    size="small"
                                    disabled={busy}
                                    variant="secondary"
                                    onClick={() =>
                                        review({
                                            url: "/admin/plans/prices/" + p.id,
                                            method: "PATCH",
                                            body: { active: !p.active },
                                            title: t(
                                                p.active ? "billing.disable" : "billing.enable",
                                            ),
                                            target,
                                            impact: t("billing.priceImpact"),
                                        })
                                    }
                                >
                                    {t(p.active ? "billing.disable" : "billing.enable")}
                                </Button>
                            </div>
                        )}
                    </div>
                );
            })}
            {write && adding && (
                <AddPrice plan={plan} refresh={refresh} close={() => setAdding(false)} />
            )}
            {dialog}
        </section>
    );
}

function AddPrice({ plan, refresh, close }: PlanProps & { close: () => void }) {
    const { t, priceLabel } = usePriceFormat();
    const { review, busy, dialog } = useBillingAction(refresh);
    const [draft, setDraft] = useState<PriceDraft>();
    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const body = {
            currency: String(data.get("currency")).toLowerCase(),
            unitAmount: Number(data.get("unitAmount")),
            interval: data.get("interval") as Price["interval"],
            intervalCount: Number(data.get("intervalCount")),
            active: true,
        };
        setDraft(body);
        review({
            method: "POST",
            url: "/admin/plans/" + plan.id + "/prices",
            body,
            title: t("billing.addPrice"),
            target: plan.name + " · " + plan.id,
            impact: (
                <>
                    <strong>{priceLabel(body)}</strong>
                    <p>{t("billing.priceHelp")}</p>
                </>
            ),
        });
    }
    if (dialog && !busy) return dialog;
    return (
        <Dialog
            title={t("billing.addPrice")}
            description={t("billing.priceHelp")}
            onClose={() => {
                if (!busy) close();
            }}
        >
            {busy ? (
                dialog
            ) : (
                <form className="mt-5 space-y-5" onSubmit={submit}>
                    <div className="grid gap-4 text-sm sm:grid-cols-2 [&_label]:grid [&_label]:content-end [&_label]:gap-1.5">
                        <label>
                            {t("billing.minor")}
                            <input
                                className={listFieldClass}
                                name="unitAmount"
                                defaultValue={draft?.unitAmount}
                                type="number"
                                min="1"
                                max="9007199254740991"
                                required
                            />
                        </label>
                        <label>
                            {t("billing.currency")}
                            <input
                                className={listFieldClass}
                                name="currency"
                                defaultValue={
                                    draft?.currency ?? plan.defaultPrice?.currency ?? "usd"
                                }
                                pattern="[a-zA-Z]{3}"
                                required
                            />
                        </label>
                        <label>
                            {t("billing.every")}
                            <input
                                className={listFieldClass}
                                type="number"
                                name="intervalCount"
                                min="1"
                                defaultValue={draft?.intervalCount ?? 1}
                                required
                            />
                        </label>
                        <label>
                            {t("billing.interval")}
                            <select
                                className={listFieldClass}
                                name="interval"
                                defaultValue={draft?.interval}
                            >
                                <option value="month">{t("admin.month")}</option>
                                <option value="year">{t("admin.year")}</option>
                            </select>
                        </label>
                    </div>
                    <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
                        <Button variant="secondary" onClick={close}>
                            {t("mfa.cancel")}
                        </Button>
                        <Button type="submit">
                            {t("billing.review")}
                            <ArrowRight size={15} aria-hidden="true" />
                        </Button>
                    </div>
                </form>
            )}
        </Dialog>
    );
}

function Impact({ plan, refresh }: PlanProps) {
    const { t } = useI18n();
    const { can } = useAdminAccess();
    const { review, busy, dialog } = useBillingAction(refresh);
    const query = "?planId=" + plan.id;
    const result = useAdminRead<{
        total: number;
        items: { id: string; accountId: string; company: string }[];
    }>("/admin/billing/subscriptions" + query + "&pageSize=5");
    const page = result.currentData;
    if (!page) return <ReadState {...result} />;
    const preview = (
        <>
            <p className="font-medium text-foreground">
                {t("billing.affected", { count: String(page.total) })}
            </p>
            {page.items.length > 0 && (
                <p>{page.items.map((row) => row.company || row.accountId).join(", ")}</p>
            )}
        </>
    );
    return (
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-card p-5 text-sm wrap-anywhere">
            <div className="space-y-1 text-muted-foreground">
                {preview}
                <Link
                    className={linkStyle + " inline-flex items-center gap-1"}
                    to={"/admin/subscriptions" + query}
                >
                    {t("billing.viewSubscriptions")}
                    <ArrowRight size={14} aria-hidden="true" />
                </Link>
            </div>
            {plan.status === "DRAFT" && can("admin.plans.write") && (
                <div>
                    {plan.canPublish ? (
                        <Button
                            disabled={busy}
                            onClick={() =>
                                review({
                                    title: t("billing.publish"),
                                    target: plan.name + " · " + plan.id,
                                    url: "/admin/plans/" + plan.id + "/publish",
                                    method: "PATCH",
                                    impact: (
                                        <>
                                            {preview}
                                            <p>{t("billing.publishImpact")}</p>
                                        </>
                                    ),
                                })
                            }
                        >
                            {t("billing.publish")}
                        </Button>
                    ) : (
                        <p>{t("billing.needPrice")}</p>
                    )}
                </div>
            )}
            {dialog}
        </section>
    );
}

export function PlanDetails({ plan, refresh }: PlanProps) {
    const { can } = useAdminAccess();
    return (
        <>
            {can("admin.subscriptions.read") && <Impact plan={plan} refresh={refresh} />}
            <Prices plan={plan} refresh={refresh} />
            {can("admin.entitlements.read") && (
                <Assignments
                    planId={plan.id}
                    target={plan.name + " · " + plan.id}
                    refresh={refresh}
                />
            )}
            {can("admin.actions.read") && <ActionHistory id={plan.id} />}
        </>
    );
}
