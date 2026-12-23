import { Mail } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { roleLabel } from "@/features/members/memberRoles";
import { getApiError } from "@/shared/api/apiError";
import { useRecordFormat } from "@/features/records/recordFormat";
import { useI18n } from "@/shared/i18n/useI18n";
import { useNotify } from "@/shared/lib/notifications";
import { Button } from "@/shared/ui/button";
import {
    type Invitation,
    useAnswerInvitationMutation,
    useIncomingInvitations,
} from "./invitationsApi";

export function InvitationCard({ invite }: { invite: Invitation }) {
    const { t, date } = useRecordFormat();
    const notify = useNotify();
    const navigate = useNavigate();
    const [respond, { isLoading, error }] = useAnswerInvitationMutation();
    async function reply(action: "accept" | "decline") {
        const response = await respond({ id: invite.id, action });
        if (!response.data) return;
        const { status, accountId, companyName } = response.data;
        notify({
            tone: "success",
            message: t(status === "ACCEPTED" ? "invite.accepted" : "invite.declined", {
                name: companyName,
            }),
        });
        if (status === "ACCEPTED") navigate(`/app/accounts/${accountId}`);
    }

    return (
        <article className="space-y-4 rounded-xl border border-border bg-card p-5 text-sm">
            <div className="flex items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand-leaf/10 text-brand-leaf">
                    <Mail size={18} aria-hidden="true" />
                </span>
                <div className="min-w-0 wrap-anywhere">
                    <h3 className="text-base font-semibold">{invite.companyName}</h3>
                    <p className="mt-1 text-muted-foreground">
                        {t("invite.by", { name: invite.inviterName })} · {roleLabel(t, invite.role)}
                    </p>
                    {invite.status === "PENDING" && (
                        <p className="mt-1 text-xs text-muted-foreground">
                            {t("invite.expires", {
                                date: date(invite.expiresAt),
                            })}
                        </p>
                    )}
                </div>
            </div>
            {invite.status === "PENDING" ? (
                <>
                    {error && (
                        <p role="alert" className="text-danger">
                            {getApiError(error, t).message}
                        </p>
                    )}
                    <div className="flex justify-end gap-2">
                        <Button
                            size="small"
                            variant="secondary"
                            disabled={isLoading}
                            onClick={() => void reply("decline")}
                        >
                            {t("invite.decline")}
                        </Button>
                        <Button
                            size="small"
                            disabled={isLoading}
                            onClick={() => void reply("accept")}
                        >
                            {t("invite.accept")}
                        </Button>
                    </div>
                </>
            ) : (
                <p role="status" className="text-center font-medium">
                    {t(`invite.status.${invite.status}`)}
                </p>
            )}
        </article>
    );
}

export function IncomingInvitations() {
    const { t } = useI18n();
    const { currentData: items, error, refetch } = useIncomingInvitations();
    if (error)
        return (
            <div className="mt-5 flex items-center justify-between gap-2 text-sm text-muted-foreground">
                {t("invite.loadFailed")}
                <Button size="small" variant="secondary" onClick={() => void refetch()}>
                    {t("accounts.retry")}
                </Button>
            </div>
        );
    if (!items?.length) return null;
    return (
        <section className="my-6 space-y-3">
            <h2 className="font-semibold">{t("invite.pending", { total: items.length })}</h2>
            {items.map((invite) => (
                <InvitationCard key={invite.id} invite={invite} />
            ))}
        </section>
    );
}
