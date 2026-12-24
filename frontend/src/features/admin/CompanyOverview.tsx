import { RefreshCw } from "lucide-react";
import { useRecordFormat } from "@/features/records/recordFormat";
import { useI18n } from "@/shared/i18n/useI18n";
import { RecordFields } from "@/shared/ui/record-fields";
import { useAdminRead } from "./access";
import { type Company, secondaryStyle } from "./companyInfo";
import { ReadState, UserLink } from "./company";

type Onboarding = {
    status: "NOT_STARTED" | "PENDING_VERIFICATION" | "ACTION_REQUIRED" | "COMPLETED" | "RESTRICTED";
    externalAccountRequired: boolean;
};

function StripeStatus({ id }: { id: string }) {
    const { t } = useI18n();
    const result = useAdminRead<Onboarding>(`/admin/accounts/${id}/onboarding`);
    const status = result.currentData;
    if (!status) return <ReadState {...result} />;
    return (
        <>
            <div className="flex items-center gap-2">
                <span className={status.status === "RESTRICTED" ? "text-danger" : undefined}>
                    {t(`admin.stripe.${status.status}`)}
                </span>
                <button
                    type="button"
                    className="rounded p-1.5 hover:bg-accent"
                    aria-label={t("subscriptions.refreshStatus")}
                    onClick={result.refetch}
                >
                    <RefreshCw size={14} />
                </button>
            </div>
            {status.externalAccountRequired && (
                <span className={secondaryStyle}>{t("admin.bankRequired")}</span>
            )}
        </>
    );
}

type Limit = {
    resource: "MEMBERS" | "CARDS" | "CARDHOLDERS" | "WALLETS";
    source: "PLAN" | "SUBSCRIPTION" | null;
    decision: {
        used: number;
        limit: number | null;
        remaining: number;
        allowed: boolean;
        reason:
            | "NO_ELIGIBLE_SUBSCRIPTION"
            | "AMBIGUOUS_SUBSCRIPTION"
            | "LIMIT_NOT_CONFIGURED"
            | "INVALID_LIMIT_CONFIGURATION"
            | "LIMIT_EXCEEDED"
            | null;
    };
};

export function ResourceLimits({ id, membersOnly = false }: { id: string; membersOnly?: boolean }) {
    const { t, locale } = useI18n();
    const result = useAdminRead<Limit[]>(`/admin/accounts/${id}/limits`);
    const rows = result.currentData;
    const count = new Intl.NumberFormat(locale);
    return (
        <section className="space-y-3">
            <h2 className="font-semibold">
                {t(membersOnly ? "admin.memberLimit" : "admin.limits")}
            </h2>
            {!rows ? (
                <ReadState {...result} />
            ) : (
                <div className={membersOnly ? "" : "grid gap-3 sm:grid-cols-2 xl:grid-cols-4"}>
                    {rows
                        .filter((row) => !membersOnly || row.resource === "MEMBERS")
                        .map(({ resource, source, decision }) => {
                            const { used, limit, remaining, reason } = decision;
                            return (
                                <article
                                    key={resource}
                                    className="space-y-3 rounded-xl border border-border bg-card p-4 text-sm"
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <h3 className="font-medium">{t(`admin.${resource}`)}</h3>
                                        {source && (
                                            <span className="text-xs text-muted-foreground">
                                                {t(`admin.${source}`)}
                                            </span>
                                        )}
                                    </div>
                                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                                        <span className="text-xl font-semibold tabular-nums">
                                            {count.format(used)}{" "}
                                            <span className="text-sm font-normal text-muted-foreground">
                                                / {limit == null ? "—" : count.format(limit)}
                                            </span>
                                        </span>
                                        {limit != null && (
                                            <span className="text-xs text-muted-foreground">
                                                {t("admin.remaining", {
                                                    count: count.format(remaining),
                                                })}
                                            </span>
                                        )}
                                    </div>
                                    {limit != null && (
                                        <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                                            <div
                                                className={
                                                    decision.allowed
                                                        ? "h-full bg-brand-leaf"
                                                        : "h-full bg-danger"
                                                }
                                                style={{
                                                    width:
                                                        (limit === 0
                                                            ? 100
                                                            : Math.min(100, (100 * used) / limit)) +
                                                        "%",
                                                }}
                                            />
                                        </div>
                                    )}
                                    {reason && (
                                        <p className="text-xs leading-relaxed text-danger">
                                            {t(`admin.${reason}`)}
                                        </p>
                                    )}
                                </article>
                            );
                        })}
                </div>
            )}
        </section>
    );
}

export function CompanyOverview({ company: c }: { company: Company }) {
    const { t, date } = useRecordFormat();
    return (
        <>
            <RecordFields
                fields={{
                    [t("accounts.owner")]: (
                        <>
                            <UserLink
                                id={c.owner.id}
                                name={c.owner.firstName + " " + c.owner.lastName}
                            />
                            <span className={secondaryStyle}>
                                {c.owner.publicId} · {c.owner.email}
                            </span>
                        </>
                    ),
                    ["Stripe Connect"]: c.connectAccountId,
                    [t("admin.onboarding")]: !c.isDeleted ? <StripeStatus id={c.id} /> : "—",
                    [t("common.email")]: c.email || "—",
                    [t("auth.phone")]: c.phone || "—",
                    [t("admin.location")]:
                        [c.city, c.state, c.country].filter(Boolean).join(", ") || "—",
                    [t("admin.created")]: date(c.createdAt),
                    [t("admin.updated")]: date(c.updatedAt),
                    [t("admin.deletedAt")]: c.isDeleted ? date(c.deletedAt) : null,
                }}
            />
            {!c.isDeleted && <ResourceLimits id={c.id} />}
        </>
    );
}
