import { useState } from "react";
import { useI18n } from "@/shared/i18n/useI18n";
import { Button } from "@/shared/ui/button";
import { listFieldClass } from "@/shared/ui/server-list";
import { useAdminAccess, useAdminRead } from "../access";
import { ReadState } from "../company";
import { secondaryStyle } from "../companyInfo";
import { resourceKeys } from "./plan";
import { LimitPreview } from "./LimitPreview";
import { panel, useBillingAction } from "./BillingAction";

export type Definition = {
    id: string;
    key: string;
    type: string;
    description: string | null;
    showInCatalog: boolean;
    displayOrder: number;
};
type Assignment = { entitlement: Definition; value: string };
type Values = Record<string, string>;
function values(rows: Assignment[]) {
    return Object.fromEntries(rows.map((row) => [row.entitlement.id, row.value])) as Values;
}

export type Override = { id: string; accountId: string; editable: boolean };
type Props = { planId: string; target: string; subscription?: Override; refresh: () => void };
export function Assignments(props: Props) {
    const definitions = useAdminRead<Definition[]>("/admin/entitlements");
    const plan = useAdminRead<Assignment[]>("/admin/plans/" + props.planId + "/entitlements");
    if (!definitions.currentData) return <ReadState {...definitions} />;
    if (!plan.currentData) return <ReadState {...plan} />;
    const data = {
        ...props,
        definitions: definitions.currentData,
        inherited: values(plan.currentData),
    };
    return props.subscription ? (
        <Overrides {...data} subscription={props.subscription} />
    ) : (
        <Editor {...data} expected={data.inherited} />
    );
}
type Data = Props & { definitions: Definition[]; inherited: Values };
function Overrides(props: Data & { subscription: Override }) {
    const result = useAdminRead<Assignment[]>(
        "/admin/subscriptions/" + props.subscription.id + "/entitlements",
    );
    return result.currentData ? (
        <Editor {...props} expected={values(result.currentData)} />
    ) : (
        <ReadState {...result} />
    );
}

function valid(key: string, value: string) {
    return (
        !resourceKeys.includes(key) ||
        (/^\d+$/.test(value) && BigInt(value) <= 9223372036854775807n)
    );
}
function Editor({
    planId,
    target,
    subscription,
    refresh,
    definitions,
    expected,
    inherited,
}: Data & { expected: Values }) {
    const { can } = useAdminAccess();
    const { t } = useI18n();
    const { review, busy, dialog } = useBillingAction(refresh);
    const editable = can("admin.entitlements.write") && (!subscription || subscription.editable);
    const [draft, setDraft] = useState(expected);
    const changed = definitions.filter((d) => (draft[d.id] || "") !== (expected[d.id] || ""));
    const invalid = changed.some(
        (d) => draft[d.id] && (!draft[d.id].trim() || !valid(d.key, draft[d.id])),
    );
    const effective = (id: string) => draft[id] || (subscription ? inherited[id] : null) || "—";
    const title = t(subscription ? "billing.saveOverrides" : "billing.saveAssignments");
    function save() {
        const changes = Object.fromEntries(changed.map(({ id }) => [id, draft[id] || null]));
        review({
            title,
            target,
            method: "PATCH",
            url: subscription
                ? `/admin/accounts/${subscription.accountId}/subscriptions/${subscription.id}/entitlements`
                : `/admin/plans/${planId}/entitlements`,
            body: subscription ? { planId, inherited, expected, changes } : { expected, changes },
            impact: (
                <>
                    <p>{t(subscription ? "billing.oneCompany" : "billing.allCompanies")}</p>
                    {changed.map((d) => (
                        <p key={d.id}>
                            <strong>{d.key}</strong> · {expected[d.id] || "—"} →{" "}
                            {draft[d.id] || t("billing.remove")} · {t("billing.effective")}{" "}
                            {effective(d.id)}
                        </p>
                    ))}
                </>
            ),
        });
    }
    return (
        <section className={panel}>
            <h2 className="text-base font-semibold">
                {t(subscription ? "billing.overrides" : "billing.assignments")}
            </h2>
            <p className="text-muted-foreground">
                {t(subscription ? "billing.overrideHelp" : "billing.assignHelp")}
            </p>
            {!definitions.length && <p>{t("billing.noDefinitions")}</p>}
            {definitions.map((d) => (
                <div key={d.id} className="grid items-center gap-3 border-t pt-3 sm:grid-cols-4">
                    <div className={subscription ? "" : "sm:col-span-2"}>
                        <strong>{d.key}</strong>
                        <span className={secondaryStyle}>
                            {d.type} · {d.description}
                        </span>
                    </div>
                    {subscription && (
                        <div>
                            <span className={secondaryStyle}>{t("billing.inherited")}</span>
                            {inherited[d.id] || "—"}
                        </div>
                    )}
                    <label className="grid gap-1">
                        <span className="text-xs text-muted-foreground">
                            {t(subscription ? "billing.override" : "billing.value")}
                        </span>
                        <input
                            aria-label={d.key}
                            className={listFieldClass}
                            disabled={!editable || busy}
                            value={draft[d.id] ?? ""}
                            maxLength={255}
                            inputMode={resourceKeys.includes(d.key) ? "numeric" : "text"}
                            onChange={(event) => setDraft({ ...draft, [d.id]: event.target.value })}
                        />
                    </label>
                    <div>
                        <span className={secondaryStyle}>{t("billing.effective")}</span>
                        <strong className={draft[d.id] !== expected[d.id] ? "text-brand-leaf" : ""}>
                            {effective(d.id)}
                        </strong>
                    </div>
                </div>
            ))}
            {subscription &&
                subscription.editable &&
                can("admin.companies.read") &&
                changed.length > 0 &&
                !invalid && (
                    <LimitPreview
                        accountId={subscription.accountId}
                        values={Object.fromEntries(
                            definitions.map((d) => [d.key, effective(d.id)]),
                        )}
                    />
                )}
            {invalid && (
                <p role="alert" className="text-danger">
                    {t("api.INVALID_ASSIGNMENT")}
                </p>
            )}
            {editable && (
                <Button disabled={busy || !changed.length || invalid} onClick={save}>
                    {title}
                </Button>
            )}
            {dialog}
        </section>
    );
}
