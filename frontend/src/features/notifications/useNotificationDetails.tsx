import * as Dialog from "@radix-ui/react-dialog";
import { useState } from "react";
import { AuditDetailsContent } from "@/features/audit/AuditDetails";
import { useI18n } from "@/shared/i18n/useI18n";
import { useNotify } from "@/shared/lib/notifications";
import { useMarkNotificationReadMutation, type InboxItem } from "./notificationsApi";

// Keep the selected event open when marking it read removes it from a filtered page.
export function useNotificationDetails(accountId: string) {
    const { t } = useI18n();
    const notify = useNotify();
    const [selected, setSelected] = useState<InboxItem>();
    const [mark] = useMarkNotificationReadMutation();
    async function show(item: InboxItem) {
        setSelected(item);
        if (item.readAt) return;
        const result = await mark({ accountId, id: item.id });
        if (result.error) notify({ message: t("inbox.saveError"), tone: "error" });
    }
    const details = (
        <Dialog.Root
            open={!!selected}
            onOpenChange={(open) => {
                if (!open) setSelected(undefined);
            }}
        >
            {selected && <AuditDetailsContent entry={selected.event} />}
        </Dialog.Root>
    );
    return { show, details };
}
