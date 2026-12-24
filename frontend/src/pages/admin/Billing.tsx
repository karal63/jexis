import { useState } from "react";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { useI18n } from "@/shared/i18n/useI18n";
import { linkStyle } from "@/features/admin/companyInfo";
import { Definitions, Plans } from "@/features/admin/billing/Catalog";

export const billingSections = {
    plans: { permission: "admin.plans.read", label: "billing.plans" },
    entitlements: { permission: "admin.entitlements.read", label: "billing.definitions" },
} as const;

export default function Billing({ section }: { section: keyof typeof billingSections }) {
    const { t } = useI18n();
    const { billingId } = useParams();
    const [version, setVersion] = useState(0);
    const refresh = () => setVersion((n) => n + 1);
    const title = t(billingSections[section].label);
    return (
        <section className="space-y-6">
            {billingId && (
                <Link
                    className={linkStyle + " inline-flex items-center gap-2 text-sm"}
                    to={"/admin/" + section}
                >
                    <ArrowLeft size={16} />
                    {title}
                </Link>
            )}
            <header className="flex items-center justify-between gap-3">
                <h1 className="font-display text-3xl font-bold tracking-tight">{title}</h1>
                <button
                    type="button"
                    className="rounded-lg border border-border bg-card p-2 hover:bg-accent"
                    aria-label={t("audit.refresh")}
                    onClick={refresh}
                >
                    <RefreshCw size={16} />
                </button>
            </header>
            <div className="space-y-5" key={section + version + ":" + (billingId ?? "")}>
                {section === "plans" ? (
                    <Plans id={billingId} refresh={refresh} />
                ) : (
                    <Definitions refresh={refresh} />
                )}
            </div>
        </section>
    );
}
