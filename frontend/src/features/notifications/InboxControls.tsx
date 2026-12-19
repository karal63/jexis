import { CheckCheck } from "lucide-react";
import { useI18n } from "@/shared/i18n/useI18n";
import { useNotify } from "@/shared/lib/notifications";
import { useMarkAllNotificationsReadMutation } from "./notificationsApi";

export function MarkAllRead({ accountId, disabled }: { accountId: string; disabled: boolean }) {
    const { t } = useI18n();
    const notify = useNotify();
    const [markAll, { isLoading }] = useMarkAllNotificationsReadMutation();
    async function mark() {
        const result = await markAll(accountId);
        if (result.error) notify({ message: t("inbox.saveError"), tone: "error" });
    }
    return (
        <button
            type="button"
            disabled={disabled || isLoading}
            onClick={mark}
            className="inline-flex items-center gap-1.5 rounded-md px-2 py-2 text-xs font-semibold text-brand-leaf hover:bg-accent focus-visible:outline-ring disabled:opacity-50"
        >
            <CheckCheck size={16} aria-hidden="true" />
            {t("inbox.markAll")}
        </button>
    );
}
