import { AdminTable } from "@/features/admin/AdminTable";
import { type Company, secondaryStyle } from "@/features/admin/companyInfo";
import { CompanyLink, CompanyStatus, UserLink } from "@/features/admin/company";
import { useRecordFormat } from "@/features/records/recordFormat";

export default function CompaniesDirectory() {
    const { t, date } = useRecordFormat();
    return (
        <section className="space-y-6">
            <header>
                <h1 className="font-display text-3xl font-bold tracking-tight">
                    {t("admin.companies")}
                </h1>
                <p className="mt-2 text-sm text-muted-foreground">{t("admin.companyIntro")}</p>
            </header>
            <AdminTable<Company>
                endpoint="/admin/accounts"
                label={t("admin.companies")}
                empty={t("admin.emptyCompanies")}
                searchPlaceholder={t("admin.companySearch")}
                defaultSort={{ sortBy: "createdAt", sortDirection: "desc" }}
                stackedOrder={["company", "status", "owner", "country", "connect", "created"]}
                filters={[
                    {
                        name: "isDeleted",
                        label: t("admin.status"),
                        options: [
                            { value: "false", label: t("admin.open") },
                            { value: "true", label: t("admin.deleted") },
                        ],
                    },
                ]}
                columns={[
                    {
                        id: "company",
                        label: t("audit.resource.ACCOUNT"),
                        sortBy: "firstName",
                        render: (c) => <CompanyLink company={c} />,
                    },
                    {
                        id: "owner",
                        label: t("accounts.owner"),
                        render: ({ owner }) => (
                            <>
                                <UserLink
                                    id={owner.id}
                                    name={owner.firstName + " " + owner.lastName}
                                />
                                <span className={secondaryStyle}>{owner.publicId}</span>
                            </>
                        ),
                    },
                    {
                        id: "country",
                        label: t("team.country"),
                        sortBy: "country",
                        render: (c) => c.country || "—",
                    },
                    {
                        id: "connect",
                        label: "Stripe Connect",
                        render: (c) => (
                            <span className="font-mono text-xs wrap-anywhere">
                                {c.connectAccountId}
                            </span>
                        ),
                    },
                    {
                        id: "status",
                        label: t("admin.status"),
                        render: (c) => <CompanyStatus company={c} />,
                    },
                    {
                        id: "created",
                        label: t("admin.created"),
                        sortBy: "createdAt",
                        render: (c) => date(c.createdAt),
                    },
                ]}
            />
        </section>
    );
}
