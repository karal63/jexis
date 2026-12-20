import { useState, type FormEvent } from "react";
import { ShieldCheck, KeyRound, Copy, Download } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useAppDispatch } from "@/app/hooks";
import { authApi } from "@/features/auth/api/authApi";
import {
    credentials,
    useTwoFactorRequest,
    type Setup,
    type RecoveryCodes,
} from "@/features/auth/api/twoFactor";
import { TwoFactorFields } from "@/features/auth/ui/TwoFactorFields";
import { FormError } from "@/features/auth/ui/AuthForm";
import { getApiError } from "@/shared/api/apiError";
import { useI18n } from "@/shared/i18n/useI18n";
import { Button } from "@/shared/ui/button";
import { Dialog } from "@/shared/ui/dialog";

type Action = "enable" | "replace" | "disable" | "regenerate";

export function TwoFactorSettings() {
    const { t } = useI18n();
    const dispatch = useAppDispatch();
    const { data, error, refetch } = authApi.useTwoFactorStatusQuery();
    const [action, setAction] = useState<Action>();
    return (
        <section aria-labelledby="two-factor-title" className="mt-8 border-t border-border pt-6">
            <h2 id="two-factor-title" className="font-display text-lg font-bold">
                {t("mfa.title")}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">{t("mfa.intro")}</p>
            {error ? (
                <Button variant="secondary" className="mt-4" onClick={() => void refetch()}>
                    {t("accounts.retry")}
                </Button>
            ) : !data ? (
                <p role="status">{t("common.wait")}</p>
            ) : (
                <>
                    {data.recovered && (
                        <p role="status" className="mt-4 rounded-lg bg-accent p-4 text-sm">
                            {t("mfa.recovered")}
                        </p>
                    )}
                    <div className="mt-4 divide-y divide-border rounded-lg border border-border px-5">
                        <div className="flex flex-wrap items-center gap-3 py-5">
                            <ShieldCheck size={18} aria-hidden className="text-brand-leaf" />
                            <div className="min-w-36 flex-1 text-sm">
                                <p className="font-semibold">{t("mfa.app")}</p>
                                <p className="text-muted-foreground">
                                    {t(data.enabled ? "mfa.enabled" : "mfa.disabled")}
                                </p>
                            </div>
                            {data.enabled ? (
                                <>
                                    <Button
                                        variant="secondary"
                                        size="small"
                                        onClick={() => setAction("replace")}
                                    >
                                        {t("mfa.replace")}
                                    </Button>
                                    <Button
                                        variant="secondary"
                                        size="small"
                                        className="text-danger"
                                        onClick={() => setAction("disable")}
                                    >
                                        {t("mfa.disable")}
                                    </Button>
                                </>
                            ) : (
                                <Button onClick={() => setAction("enable")}>
                                    {t("mfa.enable")}
                                </Button>
                            )}
                        </div>
                        {data.enabled && (
                            <div className="flex flex-wrap items-center gap-3 py-5">
                                <KeyRound size={18} aria-hidden className="text-brand-leaf" />
                                <div className="min-w-36 flex-1 text-sm">
                                    <p className="font-semibold">{t("mfa.codes")}</p>
                                    <p className="text-muted-foreground">
                                        {t("mfa.remaining", { remaining: data.remaining })}
                                    </p>
                                </div>
                                <Button
                                    size="small"
                                    variant="secondary"
                                    onClick={() => setAction("regenerate")}
                                >
                                    {t("mfa.regenerate")}
                                </Button>
                            </div>
                        )}
                    </div>
                </>
            )}
            {action && (
                <ManagementDialog
                    action={action}
                    recovered={!!data?.recovered}
                    close={() => setAction(undefined)}
                    changed={() => {
                        void refetch();
                        dispatch(authApi.util.invalidateTags(["Sessions"]));
                    }}
                />
            )}
        </section>
    );
}

function ManagementDialog({
    action,
    recovered,
    close,
    changed,
}: {
    action: Action;
    recovered: boolean;
    close: () => void;
    changed: () => void;
}) {
    const { t } = useI18n();
    const post = useTwoFactorRequest();
    const [setup, setSetup] = useState<Setup>();
    const [codes, setCodes] = useState<string[]>();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string>();
    const [expired, setExpired] = useState(false);
    const needsCode = action !== "enable" && !(action === "replace" && recovered);
    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy) return;
        const fields = credentials(event.currentTarget);
        setError(undefined);
        setBusy(true);
        try {
            if (setup) {
                const result = await post<RecoveryCodes>("confirm", {
                    challengeId: setup.challengeId,
                    code: fields.code,
                });
                setSetup(undefined);
                setCodes(result.codes);
            } else if (action === "disable") {
                await post("disable", fields);
                close();
            } else if (action === "regenerate") {
                setCodes((await post<RecoveryCodes>("recovery-codes", fields)).codes);
            } else {
                setSetup(await post<Setup>("setup", fields));
                return;
            }
            changed();
        } catch (reason) {
            const failure = getApiError(reason, t);
            setExpired(failure.code === "MFA_EXPIRED");
            setError(failure.message);
            if (failure.code === "MFA_EXPIRED" || typeof failure.status === "string") changed();
        } finally {
            setBusy(false);
        }
    }

    if (codes) return <SaveCodes codes={codes} close={close} />;
    return (
        <Dialog
            title={t(setup ? "mfa.scan" : `mfa.${action}`)}
            description={t(setup ? "mfa.scanHelp" : `mfa.${action}Help`)}
            onClose={() => {
                if (!busy) close();
            }}
        >
            <form key={setup ? "confirm" : action} className="mt-5" onSubmit={submit}>
                {setup && !expired && (
                    <>
                        <QRCodeSVG
                            value={setup.uri}
                            size={184}
                            marginSize={4}
                            title={t("mfa.scan")}
                            className="mx-auto"
                        />
                        <details className="mb-4 text-sm">
                            <summary className="cursor-pointer text-center text-brand-leaf">
                                {t("mfa.manual")}
                            </summary>
                            <code className="mt-2 block select-all break-all text-center">
                                {setup.secret}
                            </code>
                        </details>
                    </>
                )}
                {!expired && <TwoFactorFields password={!setup} code={!!setup || needsCode} />}
                <FormError message={error} />
                <div className="flex flex-wrap justify-end gap-2">
                    <Button variant="secondary" onClick={close} disabled={busy}>
                        {t("mfa.cancel")}
                    </Button>
                    {!expired && (
                        <Button type="submit" disabled={busy}>
                            {t(
                                busy
                                    ? "common.wait"
                                    : setup
                                      ? "mfa.verify"
                                      : action === "disable" || action === "regenerate"
                                        ? `mfa.${action}`
                                        : "mfa.continue",
                            )}
                        </Button>
                    )}
                </div>
            </form>
        </Dialog>
    );
}

function SaveCodes({ codes, close }: { codes: string[]; close: () => void }) {
    const { t } = useI18n();
    const [saved, setSaved] = useState(false);
    const [copy, setCopy] = useState<"copy" | "copied" | "copyFailed">("copy");
    const text = codes.join("\n");
    async function copyAll() {
        try {
            await navigator.clipboard.writeText(text);
            setCopy("copied");
        } catch {
            setCopy("copyFailed");
        }
    }
    function download() {
        const link = document.createElement("a");
        link.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
        link.download = "jexis-recovery-codes.txt";
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    }
    return (
        <Dialog
            title={t("mfa.save")}
            description={t("mfa.saveHelp")}
            onClose={() => {
                if (saved) close();
            }}
        >
            <div className="mt-4 grid gap-2 rounded-lg bg-accent p-4 text-center font-mono text-xs sm:grid-cols-2">
                {codes.map((code) => (
                    <code key={code}>{code}</code>
                ))}
            </div>
            <div className="my-4 flex flex-wrap gap-2">
                <Button size="small" variant="secondary" onClick={copyAll}>
                    <Copy size={14} />
                    {t(`mfa.${copy}`)}
                </Button>
                <Button size="small" variant="secondary" onClick={download}>
                    <Download size={14} />
                    {t("mfa.download")}
                </Button>
            </div>
            <label className="flex items-center gap-2 text-sm">
                <input
                    type="checkbox"
                    checked={saved}
                    onChange={(event) => setSaved(event.target.checked)}
                />
                {t("mfa.saved")}
            </label>
            <Button className="mt-5 w-full" disabled={!saved} onClick={close}>
                {t("mfa.done")}
            </Button>
        </Dialog>
    );
}
