import { Pencil, ShieldCheck, UserRoundMinus, UserRoundPlus } from "lucide-react";
import { useState } from "react";
import { getApiError } from "@/shared/api/apiError";
import { useI18n } from "@/shared/i18n/useI18n";
import { useNotify } from "@/shared/lib/notifications";
import { Button } from "@/shared/ui/button";
import { Dialog } from "@/shared/ui/dialog";
import { listFieldClass } from "@/shared/ui/server-list";
import {
    type AssignableRole,
    type Member,
    useEditMemberDisplayNameMutation,
    useEditMemberRoleMutation,
    useRemoveMemberMutation,
} from "./membersApi";

import { useInviteEmployeeMutation, type Invitation } from "@/features/invitations/invitationsApi";
import { assignableRoles, roleLabel } from "./memberRoles";

export type MemberAction =
    | { type: "add"; defaults?: Pick<Invitation, "email" | "role"> }
    | { type: "name" | "role" | "remove"; member: Member };

const actionIcons = {
    add: UserRoundPlus,
    name: Pencil,
    role: ShieldCheck,
    remove: UserRoundMinus,
};

export function MemberActionIcon({ type }: { type: MemberAction["type"] }) {
    const Icon = actionIcons[type];
    return <Icon size={16} className="shrink-0" aria-hidden="true" />;
}

export function MemberActionDialog({
    accountId,
    action,
    onClose,
    onSuccess,
    canInviteAdmin = false,
}: {
    accountId: string;
    action: MemberAction;
    onClose: () => void;
    onSuccess?: () => void;
    canInviteAdmin?: boolean;
}) {
    const { t } = useI18n();
    const notify = useNotify();
    const [add, addResult] = useInviteEmployeeMutation();
    const [editName, nameResult] = useEditMemberDisplayNameMutation();
    const [editRole, roleResult] = useEditMemberRoleMutation();
    const [remove, removeResult] = useRemoveMemberMutation();
    const [error, setError] = useState<unknown>(null);
    const pending =
        addResult.isLoading ||
        nameResult.isLoading ||
        roleResult.isLoading ||
        removeResult.isLoading;
    const member = action.type === "add" ? undefined : action.member;

    async function submit(data: FormData) {
        setError(null);
        try {
            const role: AssignableRole = data.get("role") === "ADMIN" ? "ADMIN" : "MEMBER";
            let affectedMember = member;
            let email = "";
            if (action.type === "add") {
                email = String(data.get("email")).trim();
                await add({
                    accountId,
                    email,
                    role,
                }).unwrap();
            } else {
                const key = { accountId, memberId: action.member.id };
                switch (action.type) {
                    case "name":
                        affectedMember = await editName({
                            ...key,
                            displayName: String(data.get("displayName")).trim() || null,
                        }).unwrap();
                        break;
                    case "role":
                        affectedMember = await editRole({ ...key, role }).unwrap();
                        break;
                    case "remove":
                        await remove(key).unwrap();
                        break;
                }
            }
            notify({
                tone: "success",
                message: t(`team.success.${action.type}`, {
                    name:
                        email ||
                        affectedMember?.effectiveDisplayName ||
                        affectedMember?.user.email ||
                        "",
                }),
            });
            onSuccess?.();
            onClose();
        } catch (failure) {
            setError(failure);
        }
    }

    return (
        <Dialog
            title={t(`team.action.${action.type}`)}
            description={t(`team.dialog.${action.type}`, {
                name: member?.effectiveDisplayName ?? "",
            })}
            alert={action.type === "remove"}
            onClose={() => {
                if (!pending) onClose();
            }}
        >
            <form
                className="mt-5 space-y-4"
                onSubmit={(event) => {
                    event.preventDefault();
                    if (!pending) void submit(new FormData(event.currentTarget));
                }}
            >
                {action.type === "add" && (
                    <label className="grid gap-1.5 text-sm font-medium">
                        {t("common.email")}
                        <input
                            name="email"
                            type="email"
                            defaultValue={action.defaults?.email}
                            className={listFieldClass}
                            required
                            maxLength={255}
                            spellCheck={false}
                            autoCapitalize="none"
                            autoComplete="off"
                            disabled={pending}
                        />
                    </label>
                )}
                {(action.type === "add" || action.type === "role") && (
                    <label className="grid gap-1.5 text-sm font-medium">
                        {t("team.role")}
                        <select
                            name="role"
                            className={listFieldClass}
                            defaultValue={
                                action.type === "add"
                                    ? (action.defaults?.role ?? "MEMBER")
                                    : member?.role
                            }
                            disabled={pending}
                        >
                            {assignableRoles
                                .filter(
                                    (role) =>
                                        action.type !== "add" ||
                                        role === "MEMBER" ||
                                        canInviteAdmin,
                                )
                                .map((role) => (
                                    <option key={role} value={role}>
                                        {roleLabel(t, role)}
                                    </option>
                                ))}
                        </select>
                    </label>
                )}
                {action.type === "name" && (
                    <label className="grid gap-1.5 text-sm font-medium">
                        {t("team.displayName")}
                        <input
                            name="displayName"
                            className={listFieldClass}
                            maxLength={100}
                            disabled={pending}
                            defaultValue={action.member.displayName ?? ""}
                            placeholder={`${action.member.user.firstName} ${action.member.user.lastName}`.trim()}
                        />
                    </label>
                )}
                {error != null && (
                    <p role="alert" className="text-sm text-danger">
                        {getApiError(error, t).message}
                    </p>
                )}
                <div className="flex flex-wrap justify-end gap-2">
                    <Button variant="secondary" disabled={pending} onClick={onClose}>
                        {t("team.cancel")}
                    </Button>
                    <Button
                        type="submit"
                        disabled={pending}
                        className={
                            action.type === "remove"
                                ? "bg-destructive text-card hover:bg-destructive/85"
                                : undefined
                        }
                    >
                        {!pending && <MemberActionIcon type={action.type} />}
                        {pending ? t("common.wait") : t(`team.confirm.${action.type}`)}
                    </Button>
                </div>
            </form>
        </Dialog>
    );
}
