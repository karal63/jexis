import { useLocation, useParams } from "react-router-dom";
import { useI18n } from "@/shared/i18n/useI18n";

export function useMemberReturn() {
    const { accountId } = useParams();
    const { state } = useLocation();
    const { t } = useI18n();
    const origin = state?.memberReturn;
    if (
        typeof origin?.to !== "string" ||
        !origin.to.startsWith(`/app/accounts/${accountId}/members/`)
    ) {
        return undefined;
    }
    return { to: origin.to, state: origin.state, label: t("team.backToMember") };
}
