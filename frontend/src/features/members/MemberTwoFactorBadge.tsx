import { ShieldCheck, ShieldOff } from "lucide-react";
import { PaymentBadge } from "@/features/records/PaymentReceipt";
import { useI18n } from "@/shared/i18n/useI18n";

export function MemberTwoFactorBadge({ enabled }: { enabled: boolean }) {
    const { t } = useI18n();
    return (
        <PaymentBadge
            icon={enabled ? ShieldCheck : ShieldOff}
            tone={enabled ? "success" : "neutral"}
        >
            {t(enabled ? "mfa.enabled" : "mfa.disabled")}
        </PaymentBadge>
    );
}
