import { useLocation, useNavigate, useParams } from "react-router-dom";
import { useAppSelector } from "@/app/hooks";
import { useAccountQuery } from "@/features/accounts";
import { accountName } from "@/features/accounts/model/accountName";
import { AccountMembershipBoundary } from "@/features/accounts/ui/AccountPermissionGuard";
import { AuthLayout, LoginForm } from "@/features/auth";
import { CreateCardholderForm } from "@/features/cardholders/CreateCardholderForm";
import { useI18n } from "@/shared/i18n/useI18n";
import { useNotify } from "@/shared/lib/notifications";
import { Button } from "@/shared/ui/button";

function CardholderSetup({
    accountId,
    invitation,
    userId,
    email,
}: {
    accountId: string;
    invitation: string;
    userId: string;
    email: string;
}) {
    const { t } = useI18n();
    const notify = useNotify();
    const navigate = useNavigate();
    const { currentData: account } = useAccountQuery(accountId);

    return (
        <main className="mx-auto min-h-dvh max-w-3xl space-y-4 p-5 sm:p-8">
            <h1 className="font-display text-2xl font-bold">{t("cardholders.setupTitle")}</h1>
            {account && <p className="text-sm text-muted-foreground">{accountName(account)}</p>}
            <p className="text-sm text-muted-foreground">{email}</p>
            <CreateCardholderForm
                accountId={accountId}
                userId={userId}
                country={account?.country ?? undefined}
                invitation={invitation}
                cancelPath="/app"
                onCreated={() => {
                    notify({ tone: "success", message: t("cardholders.success.create") });
                    navigate(`/app/accounts/${accountId}`, { replace: true });
                }}
            />
        </main>
    );
}

export default function CardholderSetupPage() {
    const { accountId = "" } = useParams();
    const { hash } = useLocation();
    const invitation = hash.slice(1);
    const user = useAppSelector((state) => state.session.user);
    const { t } = useI18n();

    if (!invitation) {
        return (
            <main className="mx-auto min-h-dvh max-w-3xl space-y-4 p-5 sm:p-8">
                <h1 className="font-display text-2xl font-bold">{t("cardholders.setupTitle")}</h1>
                <p role="alert">{t("cardholders.setupLinkInvalid")}</p>
                <Button to="/app">{t("accounts.home")}</Button>
            </main>
        );
    }
    if (!user) {
        return (
            <AuthLayout mode="login">
                <p className="mb-4 text-sm text-muted-foreground">{t("cardholders.setupSignIn")}</p>
                <LoginForm />
            </AuthLayout>
        );
    }
    return (
        <AccountMembershipBoundary>
            <CardholderSetup
                key={invitation}
                accountId={accountId}
                invitation={invitation}
                userId={user.id}
                email={user.email}
            />
        </AccountMembershipBoundary>
    );
}
