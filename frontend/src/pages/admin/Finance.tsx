import { useState } from "react";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useI18n } from "@/shared/i18n/useI18n";
import { linkStyle } from "@/features/admin/companyInfo";
import { FinancialDirectory } from "@/features/admin/finance/Directory";
import { FinanceDetails } from "@/features/admin/finance/Details";
import { Reviews } from "@/features/admin/finance/Reviews";
import { FinancialActivity } from "@/features/admin/finance/Activity";
import { financeScope } from "@/features/admin/finance/scope";
import { catalog, type Section } from "@/features/admin/finance/catalog";
import { CompanyReference } from "@/features/admin/finance/Links";

const filters = {
    accountId: "admin.companyId",
    commandId: "audit.requestId",
    walletId: "wallets.id",
    cardId: "audit.resource.CARD",
    cardHolderId: "team.cardholder",
    authorizationId: "authorizations.id",
    transactionId: "transactions.id",
    externalAccountId: "audit.bankAccountId",
} as const;

export default function Finance({ section }: { section: Section }) {
    const { t } = useI18n();
    const { financialId } = useParams();
    const [params] = useSearchParams();
    const [refresh, setRefresh] = useState(0);
    const scope = financeScope(section, params);
    const keys = Object.keys(filters) as (keyof typeof filters)[];
    const path = "/admin/" + section;
    const query = new URLSearchParams(scope).toString();
    const title = t(catalog[section].label);
    return (
        <section className="space-y-6">
            {financialId && (
                <Link
                    className={linkStyle + " inline-flex items-center gap-2 text-sm"}
                    to={path + (query ? "?" + query : "")}
                >
                    <ArrowLeft size={16} aria-hidden="true" />
                    {title}
                </Link>
            )}
            <header className="flex items-center justify-between gap-3">
                <h1 className="font-display text-3xl font-bold tracking-tight">{title}</h1>
                <button
                    type="button"
                    className="rounded-lg border border-border bg-card p-2 hover:bg-accent"
                    aria-label={t("audit.refresh")}
                    onClick={() => setRefresh((n) => n + 1)}
                >
                    <RefreshCw size={16} />
                </button>
            </header>
            {query && !financialId && (
                <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                    {keys
                        .filter((key) => scope[key])
                        .map((key) => (
                            <span className="wrap-anywhere" key={key}>
                                {t(filters[key])} ·{" "}
                                {key === "accountId" ? (
                                    <CompanyReference id={scope[key]} />
                                ) : (
                                    scope[key]
                                )}
                            </span>
                        ))}
                    <Link to={path} className={linkStyle}>
                        {t("admin.showAll")}
                    </Link>
                </div>
            )}
            <div className="space-y-5" key={section + query + refresh}>
                {section === "reconciliation" || section === "action-required" ? (
                    <Reviews section={section} scope={scope} />
                ) : section === "financial-activity" ? (
                    <FinancialActivity scope={scope} />
                ) : financialId ? (
                    <FinanceDetails id={financialId} section={section} scope={scope} />
                ) : (
                    <FinancialDirectory section={section} scope={scope} />
                )}
            </div>
        </section>
    );
}
