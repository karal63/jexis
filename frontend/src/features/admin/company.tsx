import { Link } from "react-router-dom";
import { useI18n } from "@/shared/i18n/useI18n";
import { getApiError } from "@/shared/api/apiError";
import { Button } from "@/shared/ui/button";
import { useAdminAccess } from "./access";
import { type Company, companyName, linkStyle, secondaryStyle } from "./companyInfo";

export function CompanyLink({ company }: { company: Company }) {
    return (
        <div>
            <Link className={linkStyle} to={"/admin/companies/" + company.id}>
                {companyName(company)}
            </Link>
            <span className={secondaryStyle}>{company.id}</span>
        </div>
    );
}

export function UserLink({ id, name }: { id: string; name?: string }) {
    const { can } = useAdminAccess();
    return can("admin.users.read") ? (
        <Link className={linkStyle} to={"/admin/users/" + id}>
            {name || id}
        </Link>
    ) : (
        <span className="wrap-anywhere">{name || id}</span>
    );
}

export function CompanyStatus({ company }: { company: Company }) {
    const { t } = useI18n();
    return (
        <span
            className={
                "inline-flex rounded-full px-2.5 py-1 text-xs font-medium " +
                (company.isDeleted
                    ? "bg-danger-bg text-danger"
                    : "bg-brand-leaf/10 text-brand-leaf")
            }
        >
            {t(company.isDeleted ? "admin.deleted" : "admin.open")}
        </span>
    );
}

export function ReadState({
    error,
    refetch,
    missing,
}: {
    error?: unknown;
    refetch: () => void;
    missing?: string;
}) {
    const { t } = useI18n();
    if (!error)
        return (
            <p role="status" className="text-sm text-muted-foreground">
                {t("route.loading")}
            </p>
        );
    const absent = missing && getApiError(error).status === 404;
    return (
        <div className="space-y-2 text-sm">
            <p role="alert">{absent ? missing : getApiError(error, t).message}</p>
            {!absent && (
                <Button variant="secondary" size="small" onClick={refetch}>
                    {t("session.retry")}
                </Button>
            )}
        </div>
    );
}
