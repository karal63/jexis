import * as Toast from "@radix-ui/react-toast";
import { CircleAlert, CircleCheck, Info, X } from "lucide-react";
import { useI18n } from "@/shared/i18n/useI18n";
import type { Notification } from "@/shared/lib/notifications";
import { cn } from "@/shared/lib/utils";

export type NotificationEntry = Notification & { id: number };

const appearance = {
    info: { Icon: Info, className: "bg-accent text-accent-foreground" },
    success: { Icon: CircleCheck, className: "bg-accent text-brand-leaf" },
    error: { Icon: CircleAlert, className: "bg-danger-bg text-danger" },
};

export default function NotificationViewport({
    notifications,
    onDismiss,
}: {
    notifications: NotificationEntry[];
    onDismiss: (id: number) => void;
}) {
    const { t } = useI18n();
    return (
        <Toast.Provider duration={5000} label={t("notifications.title")} swipeDirection="right">
            {notifications.slice(0, 3).map(({ id, message, tone = "info" }) => {
                const { Icon, className } = appearance[tone];
                return (
                    <Toast.Root
                        key={id}
                        open
                        onOpenChange={(open) => {
                            if (!open) {
                                onDismiss(id);
                            }
                        }}
                        className="pointer-events-auto grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-border bg-popover p-3 text-popover-foreground shadow-lg outline-none focus-visible:ring-2 focus-visible:ring-ring data-[swipe=move]:translate-x-(--radix-toast-swipe-move-x) motion-safe:data-[state=open]:animate-in motion-safe:data-[state=open]:fade-in motion-safe:data-[state=open]:slide-in-from-bottom-2"
                    >
                        <span
                            aria-hidden="true"
                            className={cn("grid size-8 place-items-center rounded-lg", className)}
                        >
                            <Icon size={18} />
                        </span>
                        <Toast.Description className="text-sm font-medium wrap-break-word">
                            {message}
                        </Toast.Description>
                        <Toast.Close
                            aria-label={t("notifications.dismiss")}
                            className="grid size-8 cursor-pointer place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                        >
                            <X size={16} aria-hidden="true" />
                        </Toast.Close>
                    </Toast.Root>
                );
            })}
            <Toast.Viewport
                label={t("notifications.keyboardLabel")}
                className="pointer-events-none fixed inset-x-0 bottom-0 z-[60] mx-auto flex w-full max-w-sm list-none flex-col gap-2 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] outline-none sm:right-0 sm:left-auto"
            />
        </Toast.Provider>
    );
}
