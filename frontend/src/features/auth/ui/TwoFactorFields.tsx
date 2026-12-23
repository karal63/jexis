import { Fragment, useId, useRef, useState } from "react";
import { OTPInput, REGEXP_ONLY_DIGITS } from "input-otp";
import { useI18n } from "@/shared/i18n/useI18n";
import { cn } from "@/shared/lib/utils";
import { FormField } from "@/shared/ui/form-field";
import { PasswordInput } from "@/shared/ui/password-input";

function AuthenticatorCode({ busy }: { busy: boolean }) {
    const { t } = useI18n();
    const id = useId();
    const input = useRef<HTMLInputElement>(null);
    const [digits, setDigits] = useState("");

    function submitCode() {
        const form = input.current?.form;
        if (busy || !form?.checkValidity()) return;
        form.requestSubmit();
        // The form reads the code synchronously. Start fresh if the user needs to retry.
        setDigits("");
    }

    function preparePaste(value: string) {
        const pasted = value.replace(/[\s-]/g, "");
        if (!/^[0-9]{1,6}$/.test(pasted)) return "";
        // Replace a partial entry instead of submitting a mixture of two codes.
        if (pasted.length === 6) input.current?.select();
        return pasted;
    }

    return (
        <div className="pb-5">
            <div className="mb-2.5 flex items-center justify-between gap-2 text-xs">
                <label htmlFor={id} className="font-semibold text-foreground/90">
                    {t("mfa.code")}
                </label>
                <span role="status" className="text-muted-foreground">
                    {busy && t("common.wait")}
                </span>
            </div>
            <OTPInput
                ref={input}
                id={id}
                name="code"
                autoFocus
                readOnly={busy}
                value={digits}
                onChange={setDigits}
                onComplete={submitCode}
                required
                minLength={6}
                maxLength={6}
                autoComplete="one-time-code"
                inputMode="numeric"
                pattern={REGEXP_ONLY_DIGITS}
                pasteTransformer={preparePaste}
                containerClassName="h-12 w-full sm:h-14"
                pushPasswordManagerStrategy="none"
                render={({ slots }) => (
                    <div
                        aria-hidden="true"
                        className="grid h-full w-full grid-cols-[repeat(3,minmax(0,1fr))_auto_repeat(3,minmax(0,1fr))] items-center gap-1.5 sm:gap-2"
                    >
                        {slots.map(({ char, isActive, hasFakeCaret }, index) => (
                            <Fragment key={index}>
                                {index === 3 && (
                                    <span className="h-0.5 w-2 rounded-full bg-muted-foreground/40 sm:w-3" />
                                )}
                                <span
                                    className={cn(
                                        "grid h-full place-items-center rounded-lg border font-display text-xl font-bold tabular-nums transition-colors sm:text-2xl",
                                        char
                                            ? "border-brand-leaf/30 bg-brand-leaf/5"
                                            : "border-input bg-background",
                                        isActive &&
                                            "border-brand-leaf bg-card ring-3 ring-brand-leaf/15",
                                    )}
                                >
                                    {char ??
                                        (hasFakeCaret ? (
                                            <span className="h-6 w-0.5 rounded-full bg-brand-leaf motion-safe:animate-pulse" />
                                        ) : (
                                            <span className="size-1.5 rounded-full bg-muted-foreground/25" />
                                        ))}
                                </span>
                            </Fragment>
                        ))}
                    </div>
                )}
            />
        </div>
    );
}

export function TwoFactorFields({
    password = false,
    code = true,
    recovery = false,
    busy = false,
    onPasswordNeeded,
}: {
    password?: boolean;
    code?: boolean;
    recovery?: boolean;
    busy?: boolean;
    onPasswordNeeded?: () => void;
}) {
    const { t } = useI18n();
    return (
        <>
            {password && (
                <PasswordInput
                    name="password"
                    autoComplete="current-password"
                    required
                    maxLength={128}
                    label={t("mfa.password")}
                    onInvalid={(event) => {
                        event.currentTarget.focus();
                        onPasswordNeeded?.();
                    }}
                />
            )}
            {code &&
                (recovery ? (
                    <FormField
                        label={t("mfa.recovery")}
                        name="code"
                        autoFocus
                        autoComplete="one-time-code"
                        required
                        maxLength={32}
                        placeholder="XXXX-XXXX-XXXX-XXXX"
                        className="font-mono uppercase"
                    />
                ) : (
                    <AuthenticatorCode busy={busy} />
                ))}
        </>
    );
}
