import { ArrowLeft } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { useAdminAccess, useAdminRead } from "@/features/admin/access";
import { type Company, companyName, linkStyle } from "@/features/admin/companyInfo";
import { CompanyStatus, ReadState } from "@/features/admin/company";
import { CompanyOverview, ResourceLimits } from "@/features/admin/CompanyOverview";
import { Invitations, Memberships } from "@/features/admin/Memberships";
import { Activity, Invoices, Subscriptions } from "@/features/admin/CompanyRecords";
import { useI18n } from "@/shared/i18n/useI18n";
import { catalog, sections } from "@/features/admin/finance/catalog";
import { CompanyFinance } from "@/features/admin/finance/Activity";
import { RecordTabs } from "@/shared/ui/record-tabs";

function CompanySections({ company }: { company: Company }) {
    const { t } = useI18n();
    const { can } = useAdminAccess();
    const { section = "overview", recordId } = useParams();
    const id = company.id;
    const base = "/admin/companies/" + id;
    const tabs = [
        {
            id: "overview",
            label: t("admin.overview"),
            to: base,
            content: <CompanyOverview company={company} />,
        },
        ...(can("admin.members.read")
            ? [
                  {
                      id: "members",
                      label: t("team.members"),
                      to: base + "/members",
                      content: <Memberships accountId={id} />,
                  },
                  {
                      id: "invitations",
                      label: t("invite.title"),
                      to: base + "/invitations",
                      content: (
                          <>
                              {!company.isDeleted && <ResourceLimits id={id} membersOnly />}
                              <Invitations accountId={id} />
                          </>
                      ),
                  },
              ]
            : []),
        ...(sections.some((section) => can(catalog[section].permission))
            ? [
                  {
                      id: "finance",
                      label: t("finance.title"),
                      to: base + "/finance",
                      content: <CompanyFinance accountId={id} />,
                  },
              ]
            : []),
        ...(can("admin.subscriptions.read")
            ? [
                  {
                      id: "subscriptions",
                      label: t("admin.subscriptions"),
                      to: base + "/subscriptions",
                      content: <Subscriptions id={id} />,
                  },
              ]
            : []),
        ...(can("admin.invoices.read")
            ? [
                  {
                      id: "invoices",
                      label: t("invoices.title"),
                      to: base + "/invoices",
                      content: <Invoices id={id} />,
                  },
              ]
            : []),
        ...(can("admin.companies.history.read")
            ? [
                  {
                      id: "activity",
                      label: t("admin.activity"),
                      to: base + "/activity",
                      content: <Activity id={id} />,
                  },
              ]
            : []),
    ];
    const active = tabs.find((tab) => tab.id === section);
    return (
        <>
            <header>
                <div className="flex flex-wrap items-center gap-3">
                    <h1 className="font-display text-3xl font-bold tracking-tight wrap-anywhere">
                        {companyName(company)}
                    </h1>
                    <CompanyStatus company={company} />
                </div>
                <p className="mt-2 text-sm wrap-anywhere text-muted-foreground">
                    {t("admin.companyId")} · {company.id}
                </p>
            </header>
            <RecordTabs label={t("audit.resource.ACCOUNT")} tabs={tabs} active={section} />
            {active && recordId && (
                <Link to={active.to} className={linkStyle + " inline-flex text-sm"}>
                    {t("admin.showAll")}
                </Link>
            )}
            {active?.content ?? <p role="alert">{t("admin.denied")}</p>}
        </>
    );
}

export default function CompanyDetails() {
    const { t } = useI18n();
    const { companyId, recordId } = useParams();
    const result = useAdminRead<Company>("/admin/accounts/" + encodeURIComponent(companyId!));
    const company = result.currentData;
    return (
        <section className="space-y-6">
            <Link
                className={linkStyle + " inline-flex items-center gap-2 text-sm"}
                to="/admin/companies"
            >
                <ArrowLeft size={16} aria-hidden="true" />
                {t("admin.backCompanies")}
            </Link>
            {company ? (
                <CompanySections company={company} key={company.id + (recordId ?? "")} />
            ) : (
                <ReadState {...result} missing={t("admin.missingCompany")} />
            )}
        </section>
    );
}
