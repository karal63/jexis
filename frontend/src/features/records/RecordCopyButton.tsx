import { Copy } from "lucide-react";
import { useI18n } from "@/shared/i18n/useI18n";
import { useNotify } from "@/shared/lib/notifications";

const labels = {
    address: { copy: "cardholders.copyAddress", success: "cardholders.addressCopied" },
    email: { copy: "cardholders.copyEmail", success: "cardholders.emailCopied" },
    publicId: { copy: "settings.copyPublicId", success: "settings.publicIdCopied" },
} as const;

export function RecordCopyButton({
    value,
    kind,
}: {
    value: string;
    kind: "address" | "email" | "publicId";
}) {
    const { t } = useI18n();
    const notify = useNotify();
    const address = kind === "address";
    const label = t(labels[kind].copy);

    async function copy() {
        try {
            await navigator.clipboard.writeText(value);
            notify({
                tone: "success",
                message: t(labels[kind].success),
            });
        } catch {
            notify({ tone: "error", message: t("cardholders.copyFailed") });
        }
    }

    return (
        <button
            type="button"
            onClick={copy}
            aria-label={label}
            title={label}
            className={
                address
                    ? "-ml-2 inline-flex min-h-9 cursor-pointer items-center gap-2 self-start rounded-md px-2 text-sm font-medium hover:bg-white/10 focus-visible:outline-white"
                    : kind === "publicId"
                      ? "grid size-9 shrink-0 cursor-pointer place-items-center rounded-md text-white/85 hover:bg-white/10 focus-visible:outline-white"
                      : "grid size-9 shrink-0 cursor-pointer place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-ring"
            }
        >
            <Copy size={16} aria-hidden="true" />
            {address && label}
        </button>
    );
}
