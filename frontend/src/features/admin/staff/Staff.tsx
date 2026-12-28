import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useI18n } from "@/shared/i18n/useI18n";
import { useRecordFormat } from "@/features/records/recordFormat";
import { Button } from "@/shared/ui/button";
import { listFieldClass } from "@/shared/ui/server-list";
import { AdminTable } from "../AdminTable";
import { useAdminAccess, useAdminRead, type AdminPermission } from "../access";
import { ReadState } from "../company";
import { linkStyle, secondaryStyle } from "../companyInfo";
import { staffRoles, type StaffRole } from "../user.types";
import { StaffEditor } from "./StaffEditor";

export type Catalog = Record<StaffRole, AdminPermission[]>;
export type Member = {
    id: string;
    publicId: string;
    name: string;
    email: string;
    roles: StaffRole[];
    active: boolean;
    enrolled: boolean;
};
type Details = { member: Member; revision: number; permissions: AdminPermission[] };
type Entry = {
    id: string;
    actorId: string;
    targetId: string;
    previousRoles: string;
    newRoles: string;
    createdAt: string;
    reason:
        | "ONBOARDING"
        | "RESPONSIBILITY_CHANGE"
        | "OFFBOARDING"
        | "SECURITY_INCIDENT"
        | "BOOTSTRAP";
};
export const staffPath = "/admin/staff";
const heading = "font-display text-3xl font-bold tracking-tight";

export function StaffDirectory() {
    const { t } = useI18n();
    const { can } = useAdminAccess();
    return (
        <section className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
                <h1 className={heading}>{t("staff.title")}</h1>
                <div className="flex flex-wrap gap-2">
                    <Button variant="secondary" to="roles">
                        {t("staff.matrix")}
                    </Button>
                    {can("admin.staff.manage") && <Button to="new">{t("staff.add")}</Button>}
                </div>
            </div>
            <AdminTable<Member>
                endpoint={staffPath}
                label={t("staff.title")}
                empty={t("admin.nothingFound")}
                searchPlaceholder={t("staff.search")}
                defaultSort={{ sortBy: "lastName", sortDirection: "asc" }}
                filters={[
                    {
                        name: "role",
                        label: t("admin.role"),
                        options: staffRoles.map((value) => ({ value, label: t(`admin.${value}`) })),
                    },
                ]}
                stackedOrder={["person", "roles", "status", "mfa"]}
                columns={[
                    {
                        id: "person",
                        label: t("admin.name"),
                        render: (m) => (
                            <>
                                <Link to={m.id} className={linkStyle}>
                                    {m.name}
                                </Link>
                                <span className={secondaryStyle}>
                                    {m.publicId} · {m.email}
                                </span>
                            </>
                        ),
                    },
                    {
                        id: "roles",
                        label: t("staff.roles"),
                        render: (m) => m.roles.map((r) => t(`admin.${r}`)).join(", "),
                    },
                    {
                        id: "status",
                        label: t("admin.status"),
                        render: (m) =>
                            t(
                                !m.active
                                    ? "staff.blocked"
                                    : m.enrolled
                                      ? "staff.ready"
                                      : "staff.setup",
                            ),
                    },
                    {
                        id: "mfa",
                        label: t("mfa.title"),
                        render: (m) => t(m.enrolled ? "mfa.enabled" : "mfa.disabled"),
                    },
                ]}
            />
        </section>
    );
}

export function StaffHistory({ id }: { id?: string }) {
    const { t, date } = useRecordFormat();
    const { can } = useAdminAccess();
    function labels(encoded: string) {
        return (
            encoded
                .split(",")
                .filter(Boolean)
                .map((r) =>
                    staffRoles.includes(r as StaffRole) ? t(`admin.${r as StaffRole}`) : r,
                )
                .join(", ") || "—"
        );
    }
    const identity = (userId: string) =>
        can("admin.staff.read") ? (
            <Link className={linkStyle} to={staffPath + "/" + userId}>
                {userId}
            </Link>
        ) : (
            userId
        );
    const Title = id ? "h2" : "h1";
    return (
        <section className="space-y-4">
            <Title className={id ? "text-lg font-semibold" : heading}>{t("staff.history")}</Title>
            <AdminTable<Entry>
                local
                endpoint={staffPath + "/history"}
                scope={id ? { userId: id } : undefined}
                label={t("staff.history")}
                empty={t("audit.empty")}
                defaultSort={{ sortBy: "createdAt", sortDirection: "desc" }}
                stackedOrder={["when", "target", "before", "after", "actor", "reason"]}
                columns={[
                    { id: "when", label: t("audit.when"), render: (e) => date(e.createdAt) },
                    { id: "target", label: t("staff.member"), render: (e) => identity(e.targetId) },
                    {
                        id: "before",
                        label: t("staff.before"),
                        render: (e) => labels(e.previousRoles),
                    },
                    { id: "after", label: t("staff.after"), render: (e) => labels(e.newRoles) },
                    {
                        id: "actor",
                        label: t("audit.actor"),
                        render: (e) =>
                            e.reason === "BOOTSTRAP" ? t("staff.BOOTSTRAP") : identity(e.actorId),
                    },
                    {
                        id: "reason",
                        label: t("team.reason"),
                        render: (e) => t(`staff.${e.reason}`),
                    },
                ]}
            />
        </section>
    );
}

export function StaffMatrix() {
    const { t } = useI18n();
    const result = useAdminRead<Catalog>(staffPath + "/roles");
    const catalog = result.currentData;
    if (!catalog) return <ReadState {...result} />;
    const permissions = [...new Set(Object.values(catalog).flat())].sort();
    return (
        <section className="space-y-5">
            <Link to={staffPath} className={linkStyle}>
                {t("staff.title")}
            </Link>
            <h1 className={heading}>{t("staff.matrix")}</h1>
            <p className="text-sm text-muted-foreground">{t("staff.combine")}</p>
            <div className="max-h-[70dvh] overflow-auto rounded-xl border">
                <table className="w-full text-center text-sm">
                    <thead className="sticky top-0 z-10 bg-card">
                        <tr>
                            <th className="sticky left-0 bg-card p-3 text-left">
                                {t("staff.permission")}
                            </th>
                            {staffRoles.map((role) => (
                                <th key={role} scope="col" className="min-w-28 p-3">
                                    {t(`admin.${role}`)}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {permissions.map((p) => (
                            <tr key={p} className="border-t even:bg-muted/30">
                                <th
                                    scope="row"
                                    title={p}
                                    className="sticky left-0 max-w-44 min-w-36 bg-card p-3 text-left font-medium"
                                >
                                    {t(p)}
                                </th>
                                {staffRoles.map((role) => (
                                    <td key={role} className="p-3">
                                        {catalog[role]?.includes(p) ? (
                                            <span
                                                className="font-bold text-brand-leaf"
                                                aria-label={t("mfa.enabled")}
                                            >
                                                ✓
                                            </span>
                                        ) : (
                                            "—"
                                        )}
                                    </td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </section>
    );
}

export function StaffLookup() {
    const { t } = useI18n();
    const [query, setQuery] = useState("");
    const [selected, select] = useState("");
    return (
        <section className="space-y-5">
            <Link to={staffPath} className={linkStyle}>
                {t("staff.title")}
            </Link>
            <h1 className={heading}>{t("staff.add")}</h1>
            <form
                className="flex flex-wrap items-end gap-3"
                onSubmit={(event) => {
                    event.preventDefault();
                    select(query.trim());
                }}
            >
                <label className="grid gap-2 text-sm font-medium">
                    {t("staff.exact")}
                    <input
                        required
                        autoComplete="off"
                        maxLength={80}
                        className={listFieldClass}
                        value={query}
                        onChange={(event) => {
                            setQuery(event.target.value);
                            select("");
                        }}
                    />
                </label>
                <Button type="submit" disabled={!query.trim()}>
                    {t("list.search")}
                </Button>
            </form>
            {selected && <StaffDetails key={selected} candidate={selected} />}
        </section>
    );
}

export function StaffDetails({ candidate }: { candidate?: string }) {
    const { userId } = useParams();
    const { t } = useI18n();
    const { can } = useAdminAccess();
    const details = useAdminRead<Details>(
        staffPath + "/" + (candidate ? "candidate" : userId),
        candidate,
    );
    const catalog = useAdminRead<Catalog>(staffPath + "/roles");
    if (!details.currentData) return <ReadState {...details} missing={t("admin.nothingFound")} />;
    if (!catalog.currentData) return <ReadState {...catalog} />;
    const { member, revision, permissions } = details.currentData;
    const Title = candidate ? "h2" : "h1";
    return (
        <section className="space-y-6">
            {!candidate && (
                <Link to={staffPath} className={linkStyle}>
                    {t("staff.title")}
                </Link>
            )}
            <div className="space-y-2 wrap-anywhere">
                <Title className={heading}>{member.name}</Title>
                <p className="text-sm text-muted-foreground">
                    {member.publicId} · {member.email}
                </p>
                <p className="text-sm">
                    {t("mfa.title")} · {t(member.enrolled ? "mfa.enabled" : "mfa.disabled")}
                </p>
                {(!member.active || !member.enrolled) && (
                    <p className="text-sm font-medium">
                        {t(member.active ? "staff.setup" : "staff.blocked")}
                    </p>
                )}
            </div>
            <StaffEditor
                key={member.id + revision}
                member={member}
                revision={revision}
                permissions={permissions}
                catalog={catalog.currentData}
                refresh={details.refetch}
            />
            {can("admin.staff.history.read") && revision > 0 && <StaffHistory id={member.id} />}
        </section>
    );
}
