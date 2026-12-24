import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useRecordFormat } from "@/features/records/recordFormat";
import { useI18n } from "@/shared/i18n/useI18n";
import { Button } from "@/shared/ui/button";
import { listFieldClass } from "@/shared/ui/server-list";
import { useAdminAccess, useAdminRead } from "../access";
import { ActionHistory } from "../AdminActions";
import { ReadState } from "../company";
import { linkStyle, secondaryStyle } from "../companyInfo";
import { Assignments, type Definition } from "./Assignments";
import { panel, useBillingAction } from "./BillingAction";

type Price = {
    id: string;
    stripePriceId: string | null;
    currency: string;
    unitAmount: number;
    interval: "month" | "year";
    intervalCount: number;
    active: boolean;
};
type Plan = {
    id: string;
    name: string;
    code: string;
    description: string | null;
    status: "PUBLISHED" | "DRAFT";
    canPublish: boolean;
    defaultPrice: Price | null;
};
type Refresh = { refresh: () => void };

function TextField({
    label,
    name,
    value,
    optional = false,
    disabled = false,
}: {
    label: string;
    name: string;
    value?: string | null;
    optional?: boolean;
    disabled?: boolean;
}) {
    return (
        <label className="grid gap-1 text-xs font-medium">
            {label}
            <input
                className={listFieldClass}
                name={name}
                defaultValue={value ?? ""}
                maxLength={255}
                required={!optional}
                readOnly={disabled}
                pattern={optional ? undefined : ".*\\S.*"}
            />
        </label>
    );
}

function DetailsForm({
    plan,
    definition,
    kind,
    refresh,
}: Refresh & { plan?: Plan; definition?: Definition; kind: "plan" | "definition" }) {
    const { t } = useI18n();
    const { review, dialog, busy } = useBillingAction(refresh);
    const item = plan ?? definition;
    const product = kind === "plan";
    const title = t(
        product
            ? plan
                ? "billing.editPlan"
                : "billing.createPlan"
            : definition
              ? "billing.editDefinition"
              : "billing.createDefinition",
    );
    const url = (product ? "/admin/plans" : "/admin/entitlements") + (item ? "/" + item.id : "");
    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const body = Object.fromEntries(
            Array.from(new FormData(event.currentTarget), ([key, value]) => [
                key,
                String(value).trim(),
            ]),
        );
        review({
            title,
            url,
            method: item ? (product ? "PATCH" : "PUT") : "POST",
            body,
            target: item?.id ?? title,
            impact: (
                <>
                    <strong>
                        {product ? body.name + " · " + body.code : body.key + " · " + body.type}
                    </strong>
                    <p>{body.description}</p>
                    <p>
                        {t(
                            item
                                ? "billing.changeDetails"
                                : product
                                  ? "billing.newDraft"
                                  : "billing.define",
                        )}
                    </p>
                </>
            ),
        });
    }
    return (
        <form className={panel} onSubmit={submit}>
            <h2 className="text-base font-semibold">{title}</h2>
            <div className="grid gap-3 sm:grid-cols-2">
                {product ? (
                    <>
                        <TextField name="name" label={t("billing.name")} value={plan?.name} />
                        <TextField
                            name="code"
                            label={t("billing.code")}
                            value={plan?.code}
                            disabled={!!plan}
                        />
                    </>
                ) : (
                    <>
                        <TextField
                            name="key"
                            label={t("billing.key")}
                            value={definition?.key}
                            disabled={!!definition}
                        />
                        <TextField name="type" label={t("billing.type")} value={definition?.type} />
                    </>
                )}
            </div>
            <TextField
                name="description"
                label={t("billing.description")}
                value={item?.description}
                optional
            />
            <div className="flex flex-wrap gap-2">
                <Button type="submit" disabled={busy}>
                    {title}
                </Button>
                {definition && (
                    <Button
                        disabled={busy}
                        variant="secondary"
                        onClick={() =>
                            review({
                                method: "DELETE",
                                title: t("billing.delete"),
                                target: definition.key + " · " + definition.id,
                                impact: t("billing.deleteHelp"),
                                url,
                            })
                        }
                    >
                        {t("billing.delete")}
                    </Button>
                )}
            </div>
            {dialog}
        </form>
    );
}

export function Definitions({ refresh }: Refresh) {
    const { can } = useAdminAccess();
    const { t } = useI18n();
    const result = useAdminRead<Definition[]>("/admin/entitlements");
    const [selected, select] = useState<string>();
    const rows = result.currentData;
    if (!rows) return <ReadState {...result} />;
    const item = rows.find((d) => d.id === selected);
    const write = can("admin.entitlements.write");
    return (
        <div className="grid items-start gap-5 lg:grid-cols-2">
            <section className={panel}>
                <p className="text-muted-foreground">{t("billing.definitionHelp")}</p>
                {write && (
                    <Button size="small" variant="secondary" onClick={() => select(undefined)}>
                        {t("billing.newDefinition")}
                    </Button>
                )}
                {!rows.length && <p>{t("billing.noDefinitions")}</p>}
                {rows.map((d) => (
                    <div key={d.id} className="border-t pt-3">
                        <button
                            className={linkStyle}
                            aria-pressed={selected === d.id}
                            onClick={() => select(d.id)}
                        >
                            {d.key}
                        </button>
                        <span className="ml-3 text-xs text-muted-foreground">{d.type}</span>
                        <p className={secondaryStyle}>{d.description}</p>
                    </div>
                ))}
            </section>
            <div className="space-y-5">
                {write && (
                    <DetailsForm
                        key={selected ?? "new"}
                        definition={item}
                        kind="definition"
                        refresh={refresh}
                    />
                )}
                {item && can("admin.actions.read") && <ActionHistory key={item.id} id={item.id} />}
            </div>
        </div>
    );
}

function Prices({ plan, refresh }: Refresh & { plan: Plan }) {
    const { t, amount } = useRecordFormat();
    const { can } = useAdminAccess();
    const { review, busy, dialog } = useBillingAction(refresh);
    const path = "/admin/plans/" + plan.id;
    const result = useAdminRead<Price[]>(path + "/prices");
    const write =
        can("admin.plans.write") &&
        plan.code !== "free" &&
        plan.code.toLowerCase() !== "enterprise";
    const rows = result.currentData;
    if (!rows) return <ReadState {...result} />;
    function priceLabel(p: Pick<Price, "unitAmount" | "currency" | "intervalCount" | "interval">) {
        return (
            amount({ amount: p.unitAmount, currency: p.currency }) +
            " · " +
            p.intervalCount +
            " × " +
            t(`admin.${p.interval}`)
        );
    }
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
        review({
            method: "POST",
            url: path + "/prices",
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
    return (
        <section className={panel}>
            <h2 className="text-base font-semibold">{t("billing.prices")}</h2>
            {!rows.length && <p>{t("billing.noPrices")}</p>}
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
                            <span className="ml-2 text-xs text-muted-foreground">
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
            {write && (
                <form className="space-y-3 border-t pt-4" onSubmit={submit}>
                    <p className="text-muted-foreground">{t("billing.priceHelp")}</p>
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                        <label>
                            {t("billing.minor")}
                            <input
                                className={listFieldClass}
                                name="unitAmount"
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
                                defaultValue={plan.defaultPrice?.currency ?? "usd"}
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
                                defaultValue="1"
                                required
                            />
                        </label>
                        <label>
                            {t("billing.interval")}
                            <select className={listFieldClass} name="interval">
                                <option value="month">{t("admin.month")}</option>
                                <option value="year">{t("admin.year")}</option>
                            </select>
                        </label>
                    </div>
                    <Button type="submit" disabled={busy}>
                        {t("billing.addPrice")}
                    </Button>
                </form>
            )}
            {dialog}
        </section>
    );
}

function Impact({ plan, refresh }: Refresh & { plan: Plan }) {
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
            <p>{t("billing.affected", { count: String(page.total) })}</p>
            <p>{page.items.map((row) => row.company || row.accountId).join(", ")}</p>
        </>
    );
    return (
        <section className={panel}>
            {preview}
            <Link className={linkStyle} to={"/admin/subscriptions" + query}>
                {t("billing.viewSubscriptions")}
            </Link>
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

export function Plans({ id, refresh }: Refresh & { id?: string }) {
    const { can } = useAdminAccess();
    const { t, amount } = useRecordFormat();
    const result = useAdminRead<Plan[]>("/admin/plans");
    const rows = result.currentData;
    if (!rows) return <ReadState {...result} />;
    const plan = rows.find((p) => p.id === id);
    if (!id)
        return (
            <>
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {rows.map((p) => (
                        <Link
                            className={panel + " hover:border-brand-leaf"}
                            key={p.id}
                            to={"/admin/plans/" + p.id}
                        >
                            <div className="flex items-start justify-between gap-3">
                                <strong className="text-lg">{p.name}</strong>
                                <span className="rounded-full bg-muted px-3 py-1 text-xs">
                                    {t(
                                        p.status === "DRAFT"
                                            ? "billing.draft"
                                            : "billing.published",
                                    )}
                                </span>
                            </div>
                            <p className="text-muted-foreground">
                                {p.code} · {p.description}
                            </p>
                            {p.defaultPrice && (
                                <p className="font-medium">
                                    {amount({
                                        amount: p.defaultPrice.unitAmount,
                                        currency: p.defaultPrice.currency,
                                    })}{" "}
                                    · {p.defaultPrice.intervalCount} ×{" "}
                                    {t(`admin.${p.defaultPrice.interval}`)}
                                </p>
                            )}
                        </Link>
                    ))}
                </div>
                {can("admin.plans.write") && <DetailsForm kind="plan" refresh={refresh} />}
            </>
        );
    if (!plan) return <p role="alert">{t("billing.missing")}</p>;
    return (
        <>
            <h2 className="text-xl font-semibold">
                {plan.name} · {t(plan.status === "DRAFT" ? "billing.draft" : "billing.published")}
            </h2>
            {can("admin.subscriptions.read") && <Impact plan={plan} refresh={refresh} />}
            {can("admin.plans.write") && <DetailsForm plan={plan} kind="plan" refresh={refresh} />}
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
