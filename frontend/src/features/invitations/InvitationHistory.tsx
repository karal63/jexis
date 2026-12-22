import { useState } from "react";
import { Link } from "react-router-dom";
import { roleLabel } from "@/features/members/memberRoles";
import { getApiError } from "@/shared/api/apiError";
import { useRecordFormat } from "@/features/records/recordFormat";
import { useNotify } from "@/shared/lib/notifications";
import { useServerList, type ListColumn } from "@/shared/lib/useServerList";
import { Button } from "@/shared/ui/button";
import { Dialog } from "@/shared/ui/dialog";
import { ServerList } from "@/shared/ui/server-list";
import {
    useInvitationHistoryQuery,
    useManageInvitationMutation,
    type Invitation,
} from "./invitationsApi";

export function InvitationHistory({
    accountId,
    owner,
    inviteAgain,
}: {
    accountId: string;
    owner: boolean;
    inviteAgain: (defaults: Pick<Invitation, "email" | "role">) => void;
}) {
    const { t, date } = useRecordFormat();
    const [revoking, setRevoking] = useState<Invitation>();
    const [manage, { isLoading }] = useManageInvitationMutation();
    const notify = useNotify();

    async function update(invite: Invitation, action: "revoke" | "resend") {
        try {
            await manage({ accountId, id: invite.id, action }).unwrap();
            notify({
                tone: "success",
                message: t(action === "resend" ? "invite.resent" : "invite.revoked", {
                    email: invite.email,
                }),
            });
            setRevoking(undefined);
        } catch (error) {
            notify({ tone: "error", message: getApiError(error, t).message });
        }
    }

    function actions(invite: Invitation) {
        if (invite.status === "ACCEPTED")
            return invite.memberId ? (
                <Link
                    className="font-semibold text-brand-leaf hover:underline"
                    to={invite.memberId}
                >
                    {t("invite.view")}
                </Link>
            ) : (
                "—"
            );
        if (!owner && invite.role === "ADMIN") return "—";
        if (invite.status !== "PENDING")
            return (
                <Button
                    size="small"
                    variant="secondary"
                    onClick={() => inviteAgain({ email: invite.email, role: invite.role })}
                >
                    {t("invite.again")}
                </Button>
            );
        return (
            <div className="flex flex-wrap gap-2 @3xl/list:justify-end">
                <Button
                    size="small"
                    variant="secondary"
                    disabled={isLoading}
                    onClick={() => void update(invite, "resend")}
                >
                    {t("invite.resend")}
                </Button>
                <Button
                    size="small"
                    variant="secondary"
                    className="text-danger"
                    disabled={isLoading}
                    onClick={() => setRevoking(invite)}
                >
                    {t("invite.revoke")}
                </Button>
            </div>
        );
    }
    const columns: ListColumn<Invitation>[] = [
        {
            id: "email",
            label: t("common.email"),
            render: (i) => (
                <div className="wrap-anywhere font-semibold">
                    {i.email}
                    <p className="text-xs font-normal text-muted-foreground">
                        #{i.id.slice(0, 8)} · {i.inviterName}
                    </p>
                </div>
            ),
        },
        { id: "role", label: t("team.role"), render: (i) => roleLabel(t, i.role) },
        {
            id: "status",
            label: t("team.status"),
            render: (i) => (
                <span
                    className={`inline-flex rounded-md px-2 py-1 text-xs font-medium ${i.status === "ACCEPTED" ? "bg-brand-leaf/10 text-brand-leaf" : i.status === "PENDING" ? "bg-amber-500/10 text-amber-700 dark:text-amber-300" : "bg-accent text-muted-foreground"}`}
                >
                    {t(`invite.status.${i.status}`)}
                </span>
            ),
        },
        {
            id: "sent",
            label: t("invite.sent"),
            render: (i) => (
                <>
                    <time dateTime={i.lastSentAt}>{date(i.lastSentAt)}</time>
                    {i.status === "PENDING" && (
                        <p className="text-xs text-muted-foreground">
                            {t("invite.expires", { date: date(i.expiresAt) })}
                        </p>
                    )}
                </>
            ),
        },
        { id: "actions", label: t("team.actions"), render: actions },
    ];
    const state = useServerList({
        columns,
        defaultSort: { sortBy: "createdAt", sortDirection: "desc" },
    });
    const { page, pageSize, search } = state.query;
    const result = useInvitationHistoryQuery(
        { accountId, page, pageSize, search },
        { refetchOnMountOrArgChange: true, pollingInterval: 30000, skipPollingIfUnfocused: true },
    );
    return (
        <>
            <ServerList
                label={t("invite.title")}
                columns={columns}
                stackedOrder={["email", "status", "role", "sent", "actions"]}
                state={state}
                result={result}
                empty={t("invite.empty")}
                searchPlaceholder={t("invite.search")}
            />
            {revoking && (
                <Dialog
                    title={t("invite.revoke")}
                    description={t("invite.revokeConfirm", { email: revoking.email })}
                    alert
                    onClose={() => {
                        if (!isLoading) setRevoking(undefined);
                    }}
                >
                    <div className="mt-5 flex justify-end gap-3">
                        <Button
                            variant="secondary"
                            disabled={isLoading}
                            onClick={() => setRevoking(undefined)}
                        >
                            {t("team.cancel")}
                        </Button>
                        <Button
                            className="bg-destructive text-card hover:bg-destructive/85"
                            disabled={isLoading}
                            onClick={() => void update(revoking, "revoke")}
                        >
                            {t("invite.revoke")}
                        </Button>
                    </div>
                </Dialog>
            )}
        </>
    );
}
