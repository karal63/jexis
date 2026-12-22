import { useEffect } from "react";
import { useParams } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "@/app/hooks";
import { sessionReceived, useCurrentUserQuery, useLogoutMutation } from "@/features/auth";
import { ActivationNotice } from "@/features/auth/ui/ActivationNotice";
import { InvitationCard } from "@/features/invitations/IncomingInvitations";
import { useReviewInvitationQuery } from "@/features/invitations/invitationsApi";
import { getApiError } from "@/shared/api/apiError";
import { useI18n } from "@/shared/i18n/useI18n";
import { Button } from "@/shared/ui/button";
import { CenteredPage } from "@/shared/ui/centered-page";

export default function InvitationPage() {
    const { id = "" } = useParams();
    const { t } = useI18n();
    const dispatch = useAppDispatch();
    const user = useAppSelector((state) => state.session.user);
    const [logout, logoutState] = useLogoutMutation();
    const activation = useCurrentUserQuery(undefined, {
        skip: !user || user.isActivated,
        refetchOnFocus: true,
        refetchOnMountOrArgChange: true,
    });
    useEffect(() => {
        if (
            user &&
            !user.isActivated &&
            activation.data?.id === user.id &&
            activation.data.isActivated
        )
            dispatch(sessionReceived(activation.data));
    }, [user, activation.data, dispatch]);
    const {
        currentData: invite,
        error,
        refetch,
    } = useReviewInvitationQuery(id, {
        skip: !user?.isActivated,
        refetchOnMountOrArgChange: true,
        refetchOnFocus: true,
    });
    const suffix = "?invitation=" + encodeURIComponent(id);
    return (
        <CenteredPage
            title={t("invite.review")}
            description={user ? t("invite.signedIn", { email: user.email }) : t("invite.signIn")}
            backTo={user ? "/app/accounts" : "/"}
            backLabel={t(user ? "accounts.allAccounts" : "common.backToJexis")}
        >
            {!user ? (
                <div className="grid gap-3">
                    <Button to={"/login" + suffix}>{t("common.signIn")}</Button>
                    <Button to={"/signup" + suffix} variant="secondary">
                        {t("auth.createLink")}
                    </Button>
                </div>
            ) : !user.isActivated ? (
                <div className="space-y-4">
                    <ActivationNotice className="space-y-3 rounded-xl border p-5" />
                    <Button
                        className="w-full"
                        disabled={activation.isFetching}
                        onClick={() => void activation.refetch()}
                    >
                        {t("invite.checkActivation")}
                    </Button>
                    {activation.error && (
                        <p role="alert">{getApiError(activation.error, t).message}</p>
                    )}
                </div>
            ) : error ? (
                <div className="space-y-4 text-center">
                    <p role="alert" className="text-sm text-danger">
                        {getApiError(error, t).message}
                    </p>
                    <Button variant="secondary" onClick={() => void refetch()}>
                        {t("accounts.retry")}
                    </Button>
                </div>
            ) : invite ? (
                <InvitationCard key={id} invite={invite} />
            ) : (
                <p role="status">{t("common.wait")}</p>
            )}
            {user && (
                <div className="mt-5 text-center">
                    <Button
                        size="small"
                        variant="secondary"
                        disabled={logoutState.isLoading}
                        onClick={() => void logout()}
                    >
                        {t("home.signOut")}
                    </Button>
                    {logoutState.error && (
                        <p role="alert">{getApiError(logoutState.error, t).message}</p>
                    )}
                </div>
            )}
        </CenteredPage>
    );
}
