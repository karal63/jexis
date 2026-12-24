import { Link } from "react-router-dom";
import { useRecordFormat } from "@/features/records/recordFormat";
import { en, type TranslationKey } from "@/shared/i18n/en";
import { AdminTable } from "../AdminTable";
import { useAdminAccess } from "../access";
import { secondaryStyle } from "../companyInfo";
import { catalog, sections, type Scope, type Directory } from "./catalog";
import { CompanyReference, SourceLink } from "./Links";

type Event = {
    id: string;
    accountId: string;
    recordId: string;
    source: Directory;
    event: string;
    createdAt: string;
    status?: string;
    approved?: boolean;
    declineReason?: string;
    amount: number;
    currency: string;
    merchantName?: string;
};

export function FinancialActivity({
    scope,
    embedded = false,
}: {
    scope: Scope;
    embedded?: boolean;
}) {
    const { t, date, amount, value } = useRecordFormat();
    const companyColumn = {
        id: "company",
        label: t("audit.resource.ACCOUNT"),
        render: (e: Event) => <CompanyReference id={e.accountId} />,
    };
    return (
        <section className="space-y-3">
            {embedded && <h2 className="font-semibold">{t("finance.activity")}</h2>}
            <AdminTable<Event>
                local={embedded}
                endpoint="/admin/financial-activity"
                scope={scope}
                label={t("finance.activity")}
                empty={t("admin.nothingFound")}
                defaultSort={{ sortBy: "createdAt", sortDirection: "desc" }}
                stackedOrder={["event", "amount", "when", "status", "company"]}
                columns={[
                    {
                        id: "event",
                        label: t("audit.action"),
                        render: (e) => {
                            const key = ("audit.action." + e.event) as TranslationKey;
                            const label = Object.hasOwn(en, key)
                                ? t(key)
                                : e.event === "DISPUTE"
                                  ? t("audit.resource.DISPUTE")
                                  : value(e.event);
                            return (
                                <div className="flex items-start gap-3">
                                    <span
                                        className="mt-1.5 size-2 shrink-0 rounded-full bg-brand-leaf"
                                        aria-hidden="true"
                                    />
                                    <div>
                                        <SourceLink
                                            source={e.source}
                                            id={e.recordId}
                                            accountId={e.accountId}
                                        >
                                            {label}
                                        </SourceLink>
                                        <span className={secondaryStyle}>
                                            {e.merchantName || e.recordId}
                                        </span>
                                    </div>
                                </div>
                            );
                        },
                    },
                    ...(!scope.accountId ? [companyColumn] : []),
                    {
                        id: "when",
                        label: t("audit.when"),
                        sortBy: "createdAt",
                        render: (e) => date(e.createdAt),
                    },
                    {
                        id: "status",
                        label: t("admin.status"),
                        render: (e) => (
                            <>
                                {e.approved != null ? value(String(e.approved)) : value(e.status)}
                                {e.approved != null && e.status && (
                                    <span className={secondaryStyle}>{value(e.status)}</span>
                                )}
                                {e.declineReason && (
                                    <span className={secondaryStyle}>{value(e.declineReason)}</span>
                                )}
                            </>
                        ),
                    },
                    {
                        id: "amount",
                        label: t("team.amount"),
                        render: (e) => amount(e, { currencyDisplay: "code" }),
                    },
                ]}
            />
        </section>
    );
}

export function CompanyFinance({ accountId }: { accountId: string }) {
    const { can } = useAdminAccess();
    const { t } = useRecordFormat();
    return (
        <div className="space-y-6">
            <nav
                className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4"
                aria-label={t("finance.title")}
            >
                {sections
                    .filter((key) => key !== "financial-activity" && can(catalog[key].permission))
                    .map((key) => {
                        const { icon: Icon, label } = catalog[key];
                        return (
                            <Link
                                key={key}
                                className="flex items-center gap-2 rounded-lg border border-border bg-card p-3 text-sm font-medium hover:bg-accent"
                                to={"/admin/" + key + "?accountId=" + accountId}
                            >
                                <Icon size={16} aria-hidden="true" className="text-brand-leaf" />
                                {t(label)}
                            </Link>
                        );
                    })}
            </nav>
            {can("admin.financial-activity.read") && (
                <FinancialActivity embedded scope={{ accountId }} />
            )}
        </div>
    );
}
