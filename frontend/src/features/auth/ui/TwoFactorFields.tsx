import { useI18n } from "@/shared/i18n/useI18n";
import { FormField } from "@/shared/ui/form-field";
import { PasswordInput } from "@/shared/ui/password-input";

export function TwoFactorFields({ password = false, code = true, recovery = false }) {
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
                />
            )}
            {code && (
                <FormField
                    key={String(recovery)}
                    label={t(recovery ? "mfa.recovery" : "mfa.code")}
                    inputMode={recovery ? "text" : "numeric"}
                    name="code"
                    autoComplete="one-time-code"
                    required
                    pattern={recovery ? undefined : "[0-9]{6}"}
                    maxLength={recovery ? 32 : 6}
                    placeholder={recovery ? "XXXX-XXXX-XXXX-XXXX" : "000000"}
                    className={
                        recovery
                            ? "font-mono uppercase"
                            : "text-center font-mono text-lg tracking-[0.4em]"
                    }
                />
            )}
        </>
    );
}
