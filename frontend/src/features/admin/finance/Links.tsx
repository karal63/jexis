import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useAdminAccess } from "../access";
import { linkStyle } from "../companyInfo";
import { catalog, type Directory, type Scope } from "./catalog";

export function SourceLink({
    source,
    id,
    accountId,
    children,
    scope,
}: {
    source: Directory | "invoices";
    id: string;
    accountId?: string;
    children?: ReactNode;
    scope?: Scope;
}) {
    const { can } = useAdminAccess();
    const invoice = source === "invoices";
    const allowed = invoice
        ? accountId && can("admin.companies.read") && can("admin.invoices.read")
        : can(catalog[source].permission);
    const params = new URLSearchParams(scope);
    if (accountId) params.set("accountId", accountId);
    const to = invoice
        ? "/admin/companies/" + accountId + "/invoices/" + id
        : "/admin/" + source + "/" + id + (params.size ? "?" + params : "");
    return allowed ? (
        <Link to={to} className={linkStyle}>
            {children ?? id}
        </Link>
    ) : (
        <span className="wrap-anywhere">{children ?? id}</span>
    );
}

export function CompanyReference({ id, name }: { id: string; name?: string }) {
    const { can } = useAdminAccess();
    return can("admin.companies.read") ? (
        <Link className={linkStyle} to={"/admin/companies/" + id}>
            {name || id}
        </Link>
    ) : (
        <span className="wrap-anywhere">{name || id}</span>
    );
}
