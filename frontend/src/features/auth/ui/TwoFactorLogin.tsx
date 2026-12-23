import { useState, type FormEvent } from "react";
import { useAppDispatch } from "@/app/hooks";
import { useI18n } from "@/shared/i18n/useI18n";
import { getApiError } from "@/shared/api/apiError";
import { sessionReceived } from "../model/sessionSlice";
import { credentials, useTwoFactorRequest } from "../api/twoFactor";
import type { AuthUser } from "../api/auth.types";
import { AuthSubmit, FormError } from "./AuthForm";
import { TwoFactorFields } from "./TwoFactorFields";

export function TwoFactorLogin({
    back,
    onSuccess,
}: {
    back: () => void;
    onSuccess?: (recovered?: boolean) => void;
}) {
    const { t } = useI18n();
    const dispatch = useAppDispatch();
    const post = useTwoFactorRequest();
    const [recovery, setRecovery] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string>();
    const [expired, setExpired] = useState(false);

    async function verify(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy) return;
        const { code } = credentials(event.currentTarget);
        setBusy(true);
        try {
            const user = await post<AuthUser>("verify", {
                code,
                method: recovery ? "RECOVERY_CODE" : "TOTP",
            });
            dispatch(sessionReceived(user));
            onSuccess?.(recovery);
        } catch (reason) {
            const failure = getApiError(reason, t);
            setExpired(failure.code === "MFA_EXPIRED");
            setError(failure.message);
        } finally {
            setBusy(false);
        }
    }

    return (
        <form onSubmit={verify} className="space-y-4">
            <h2 className="font-display text-lg font-bold">{t("mfa.title")}</h2>
            {!expired && <TwoFactorFields recovery={recovery} busy={busy} />}
            <FormError message={error} />
            {!expired && (
                <>
                    {recovery && <AuthSubmit loading={busy}>{t("mfa.verify")}</AuthSubmit>}
                    <button
                        type="button"
                        className="block w-full text-sm font-semibold text-brand-leaf"
                        disabled={busy}
                        onClick={() => {
                            setError(undefined);
                            setRecovery(!recovery);
                        }}
                    >
                        {t(recovery ? "mfa.useApp" : "mfa.useRecovery")}
                    </button>
                </>
            )}
            <button
                type="button"
                disabled={busy}
                className="w-full text-sm text-muted-foreground"
                onClick={back}
            >
                {t("mfa.back")}
            </button>
        </form>
    );
}
