import { useEffect, useRef, useState } from "react";
import { useStore } from "react-redux";
import { useNavigate } from "react-router-dom";
import { useAppSelector } from "@/app/hooks";
import { getApiError } from "@/shared/api/apiError";
import { requestOutsideCache } from "@/shared/api/baseApi";
import { useI18n } from "@/shared/i18n/useI18n";
import { useNotify } from "@/shared/lib/notifications";
import { Button } from "@/shared/ui/button";
import { Dialog } from "@/shared/ui/dialog";
import { listFieldClass } from "@/shared/ui/server-list";
import { useAdminAccess, type AdminPermission } from "../access";
import { staffRoles, type StaffRole } from "../user.types";
import type { Catalog, Member } from "./Staff";

const reasons = [
    "ONBOARDING",
    "RESPONSIBILITY_CHANGE",
    "OFFBOARDING",
    "SECURITY_INCIDENT",
] as const;

export function StaffEditor({
    member,
    revision,
    permissions,
    catalog,
    refresh,
}: {
    member: Member;
    revision: number;
    permissions: AdminPermission[];
    catalog: Catalog;
    refresh: () => void;
}) {
    const { t } = useI18n();
    const store = useStore();
    const notify = useNotify();
    const navigate = useNavigate();
    const { can, deny } = useAdminAccess();
    const self = useAppSelector((state) => state.session.user?.id === member.id);
    const editable = can("admin.staff.manage") && !self;
    const [roles, setRoles] = useState(member.roles);
    const [confirm, setConfirm] = useState(false);
    const [busy, setBusy] = useState(false);
    const pending = useRef<AbortController | null>(null);
    useEffect(() => () => pending.current?.abort(), []);
    const changed = staffRoles.some((role) => roles.includes(role) !== member.roles.includes(role));
    const grants = changed ? [...new Set(roles.flatMap((role) => catalog[role]))] : permissions;
    const names = (list: StaffRole[]) => list.map((r) => t(`admin.${r}`)).join(", ") || "—";
    async function save(reason: string) {
        if (!editable || !changed || pending.current) return;
        const controller = new AbortController();
        pending.current = controller;
        setBusy(true);
        setConfirm(false);
        try {
            await requestOutsideCache(
                {
                    url: "/admin/staff/" + member.id + "/roles",
                    method: "PUT",
                    body: { revision, roles, reason },
                },
                store,
                controller,
            );
            if (controller.signal.aborted) return;
            notify({ tone: "success", message: t("staff.saved") });
            navigate("/admin/staff");
        } catch (error) {
            const { status, code, message } = getApiError(error, t);
            if (controller.signal.aborted || code === "MFA_CANCELLED") return;
            if (status === 403) return deny(error);
            notify({ tone: "error", message: status === 409 ? t("staff.conflict") : message });
            refresh();
        } finally {
            pending.current = null;
            setBusy(false);
        }
    }
    return (
        <div className="space-y-5">
            <fieldset disabled={busy || !editable} className="space-y-3">
                <legend className="font-semibold">{t("staff.roles")}</legend>
                <p className="text-sm text-muted-foreground">
                    {t(self ? "staff.self" : "staff.combine")}
                </p>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {staffRoles.map((role) => (
                        <label
                            key={role}
                            className="flex items-start gap-3 rounded-lg border p-4 has-checked:border-brand-leaf has-checked:bg-brand-leaf/5"
                        >
                            <input
                                type="checkbox"
                                className="mt-1 accent-brand-leaf"
                                checked={roles.includes(role)}
                                disabled={!member.active && !member.roles.includes(role)}
                                onChange={(event) =>
                                    setRoles(
                                        event.target.checked
                                            ? [...roles, role]
                                            : roles.filter((r) => r !== role),
                                    )
                                }
                            />
                            <span className="text-sm font-semibold">
                                {t(`admin.${role}`)}
                                <span className="mt-1 block font-normal text-muted-foreground">
                                    {t(`staff.about.${role}`)}
                                </span>
                            </span>
                        </label>
                    ))}
                </div>
            </fieldset>
            <div className="space-y-3" aria-live="polite">
                <h2 className="font-semibold">
                    {t("staff.preview")} · {grants.length}
                </h2>
                <ul className="flex flex-wrap gap-2">
                    {[...grants].sort().map((p) => (
                        <li className="rounded-md bg-muted px-3 py-1 text-sm" title={p} key={p}>
                            {t(p)}
                        </li>
                    ))}
                </ul>
                {roles.length === 0 && (
                    <p className="text-sm text-muted-foreground">{t("staff.none")}</p>
                )}
            </div>
            {editable && (
                <div className="flex flex-wrap gap-3">
                    <Button disabled={!changed || busy} onClick={() => setConfirm(true)}>
                        {t(roles.length ? "staff.review" : "staff.revoke")}
                    </Button>
                    {member.roles.length > 0 && roles.length > 0 && (
                        <Button
                            variant="secondary"
                            className="text-danger"
                            disabled={busy}
                            onClick={() => {
                                setRoles([]);
                                setConfirm(true);
                            }}
                        >
                            {t("staff.revoke")}
                        </Button>
                    )}
                    {changed && (
                        <Button
                            variant="secondary"
                            disabled={busy}
                            onClick={() => setRoles(member.roles)}
                        >
                            {t("mfa.cancel")}
                        </Button>
                    )}
                </div>
            )}
            {editable && confirm && (
                <Dialog
                    alert
                    title={t(roles.length ? "staff.review" : "staff.revoke")}
                    description={t("staff.impact")}
                    onClose={() => setConfirm(false)}
                >
                    <form
                        className="mt-4 space-y-4 text-sm"
                        onSubmit={(event) => {
                            event.preventDefault();
                            void save(String(new FormData(event.currentTarget).get("reason")));
                        }}
                    >
                        <strong className="wrap-anywhere">
                            {member.name} · {member.publicId}
                        </strong>
                        <p>
                            {t("staff.before")} · {names(member.roles)}
                        </p>
                        <p>
                            {t("staff.after")} · {names(roles)}
                        </p>
                        <label className="grid gap-2">
                            {t("team.reason")}
                            <select
                                className={listFieldClass}
                                required
                                name="reason"
                                defaultValue=""
                            >
                                <option disabled value="">
                                    —
                                </option>
                                {reasons.map((r) => (
                                    <option key={r} value={r}>
                                        {t(`staff.${r}`)}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <div className="flex flex-wrap gap-2">
                            <Button type="submit">{t("staff.verify")}</Button>
                            <Button variant="secondary" onClick={() => setConfirm(false)}>
                                {t("mfa.cancel")}
                            </Button>
                        </div>
                    </form>
                </Dialog>
            )}
        </div>
    );
}
