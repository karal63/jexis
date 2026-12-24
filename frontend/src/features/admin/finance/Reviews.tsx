import { useState } from "react";
import { en, type TranslationKey } from "@/shared/i18n/en";
import { useI18n } from "@/shared/i18n/useI18n";
import { useRecordFormat } from "@/features/records/recordFormat";
import { listFieldClass } from "@/shared/ui/server-list";
import { AdminTable } from "../AdminTable";
import { UserLink } from "../company";
import { secondaryStyle } from "../companyInfo";
import { catalog, type Directory, type Scope } from "./catalog";
import { CompanyReference, SourceLink } from "./Links";

const reconcile = ["RECONCILE_TRANSFER", "AMOUNT_MISMATCH", "RECONCILE_DISPUTE"] as const;
const issues = [
    ...reconcile,
    "CHECK_TRANSFER",
    "CHECK_DISPUTE",
    "CHECK_REPLACEMENT",
    "CHECK_BILLING",
] as const;
type Review = {
    id: string;
    accountId: string;
    ownerId: string;
    createdAt: string;
    issue: (typeof issues)[number];
    source: Directory | "invoices";
    amount: number;
    currency: string;
    status?: string;
};

export function Reviews({
    section,
    scope,
}: {
    section: "reconciliation" | "action-required";
    scope: Scope;
}) {
    const { locale } = useI18n();
    const { t, date, value, amount } = useRecordFormat();
    const [issue, setIssue] = useState("");
    const [now] = useState(Date.now);
    const relative = new Intl.RelativeTimeFormat(locale);
    function reviewStatus(row: Review) {
        if (!row.status) return null;
        const key =
            (row.source === "invoices" ? "subscriptions.status." : "cards.reason.") + row.status;
        return Object.hasOwn(en, key) ? t(key as TranslationKey) : value(row.status);
    }
    function age(time: string) {
        if (!time) return "—";
        const minutes = Math.max(0, Math.floor((now - Date.parse(time)) / 60000));
        return minutes < 60
            ? relative.format(-minutes, "minute")
            : minutes < 1440
              ? relative.format(-Math.floor(minutes / 60), "hour")
              : relative.format(-Math.floor(minutes / 1440), "day");
    }
    return (
        <>
            <label className="grid w-fit max-w-full gap-1 text-xs font-medium">
                {t("finance.issue")}
                <select
                    className={listFieldClass}
                    value={issue}
                    onChange={(e) => setIssue(e.target.value)}
                >
                    <option value="">{t("list.all")}</option>
                    {(section === "reconciliation" ? reconcile : issues).map((code) => (
                        <option key={code} value={code}>
                            {t(`finance.issue.${code}`)}
                        </option>
                    ))}
                </select>
            </label>
            <AdminTable<Review>
                key={issue}
                local
                endpoint={"/admin/" + section}
                scope={issue ? { ...scope, issue } : scope}
                label={t(catalog[section].label)}
                empty={t("finance.clear")}
                defaultSort={{ sortBy: "createdAt", sortDirection: "asc" }}
                stackedOrder={["issue", "age", "owner", "amount", "actions"]}
                columns={[
                    {
                        id: "issue",
                        label: t("finance.issue"),
                        render: (r) => (
                            <>
                                <SourceLink source={r.source} id={r.id} accountId={r.accountId}>
                                    {t(`finance.issue.${r.issue}`)}
                                </SourceLink>
                                <span className={secondaryStyle}>{r.id}</span>
                                {r.status && (
                                    <span className={secondaryStyle}>{reviewStatus(r)}</span>
                                )}
                            </>
                        ),
                    },
                    {
                        id: "owner",
                        label: t("finance.contact"),
                        render: (r) => (
                            <>
                                <CompanyReference id={r.accountId} />
                                <span className={secondaryStyle}>
                                    {t("accounts.owner")} · <UserLink id={r.ownerId} />
                                </span>
                            </>
                        ),
                    },
                    {
                        id: "age",
                        label: t("finance.age"),
                        sortBy: "createdAt",
                        render: (r) => (
                            <>
                                {age(r.createdAt)}
                                <span className={secondaryStyle}>{date(r.createdAt)}</span>
                            </>
                        ),
                    },
                    {
                        id: "amount",
                        label: t("team.amount"),
                        render: (r) => amount(r, { currencyDisplay: "code" }),
                    },
                    {
                        id: "actions",
                        label: t("finance.next"),
                        render: (r) => (
                            <p className="max-w-sm text-left text-sm">
                                {t(`finance.step.${r.issue}`)}
                            </p>
                        ),
                    },
                ]}
            />
        </>
    );
}
