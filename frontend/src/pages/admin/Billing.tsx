import { useState } from "react";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useI18n } from "@/shared/i18n/useI18n";
import { linkStyle } from "@/features/admin/companyInfo";
import { Records } from "@/features/admin/billing/Records";
import { Definitions, Plans } from "@/features/admin/billing/Catalog";

import { billingSections } from "@/features/admin/billing/sections";

export default function Billing({ section }: { section: keyof typeof billingSections }) {
    const { t } = useI18n();
    const [params] = useSearchParams();
    const planId = section === "subscriptions" && params.get("planId");
    const { billingId } = useParams();
    const [version, setVersion] = useState(0);
    const refresh = () => setVersion((n) => n + 1);
    const title = t(billingSections[section].label);
    const key = section + version + ":" + (billingId ?? "");
    if (section === "plans") return <Plans key={key} id={billingId} refresh={refresh} />;
    if (section === "entitlements") return <Definitions key={key} refresh={refresh} />;
    return (
        <section className="space-y-6">
            {billingId && (
                <Link
                    className={linkStyle + " inline-flex items-center gap-2 text-sm"}
                    to={
                        "/admin/" +
                        section +
                        (planId ? "?planId=" + encodeURIComponent(planId) : "")
                    }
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
            <div className="space-y-5" key={key}>
                <Records section={section} id={billingId} refresh={refresh} />
            </div>
        </section>
    );
}
