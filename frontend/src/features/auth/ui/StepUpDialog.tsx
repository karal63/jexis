import { useEffect, useState, type FormEvent } from "react";
import { useStore } from "react-redux";
import { stepUpHandlers, type StepUpPrompt } from "@/shared/api/stepUp";
import { getApiError } from "@/shared/api/apiError";
import { useI18n } from "@/shared/i18n/useI18n";
import { Dialog } from "@/shared/ui/dialog";
import { Button } from "@/shared/ui/button";
import { credentials, useTwoFactorRequest } from "../api/twoFactor";
import { FormError } from "./AuthForm";
import { TwoFactorFields } from "./TwoFactorFields";

type Interaction = { prompt: StepUpPrompt; finish: (proof: string | null) => void };

export function StepUpDialog() {
    const { getState } = useStore();
    const [current, setCurrent] = useState<Interaction>();
    useEffect(() => {
        let cancel: (() => void) | undefined;
        stepUpHandlers.set(
            getState,
            (prompt, signal) =>
                new Promise((resolve) => {
                    if (cancel || signal.aborted) return resolve(null);
                    const abort = () => finish(null);
                    function finish(proof: string | null) {
                        if (cancel !== abort) return;
                        signal.removeEventListener("abort", abort);
                        cancel = undefined;
                        setCurrent(undefined);
                        resolve(proof);
                    }
                    cancel = abort;
                    signal.addEventListener("abort", abort);
                    setCurrent({ prompt, finish });
                }),
        );
        return () => {
            stepUpHandlers.delete(getState);
            cancel?.();
        };
    }, [getState]);
    return current ? <Verification key={current.prompt.challengeId} {...current} /> : null;
}

function Verification({ prompt, finish }: Interaction) {
    const { t } = useI18n();
    const post = useTwoFactorRequest();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string>();
    const [expired, setExpired] = useState(false);
    const [codeEnteredFirst, setCodeEnteredFirst] = useState(false);
    async function verify(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy) return;
        setBusy(true);
        try {
            const { proof } = await post<{ proof: string }>("step-up", {
                challengeId: prompt.challengeId,
                ...credentials(event.currentTarget),
            });
            finish(proof);
        } catch (reason) {
            const failure = getApiError(reason, t);
            setError(failure.message);
            setExpired(failure.code === "MFA_EXPIRED");
            setBusy(false);
        }
    }
    return (
        <Dialog
            title={t("mfa.verifyIdentity")}
            description={t(`mfa.${prompt.purpose}`)}
            onClose={() => finish(null)}
        >
            <form className="mt-5" onSubmit={verify}>
                {!expired && (
                    <TwoFactorFields
                        password={prompt.passwordRequired}
                        busy={busy}
                        onPasswordNeeded={() => setCodeEnteredFirst(true)}
                    />
                )}
                <FormError message={error} />
                <div className="flex justify-end gap-2">
                    <Button variant="secondary" onClick={() => finish(null)}>
                        {t("mfa.cancel")}
                    </Button>
                    {!expired && codeEnteredFirst && (
                        <Button type="submit" disabled={busy}>
                            {t(busy ? "common.wait" : "mfa.continue")}
                        </Button>
                    )}
                </div>
            </form>
        </Dialog>
    );
}
