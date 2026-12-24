import { useI18n } from "@/shared/i18n/useI18n";
import { cn } from "@/shared/lib/utils";
import type { AdminUser } from "./user.types";

export function UserStatus({ user }: { user: AdminUser }) {
    const { t } = useI18n();
    return (
        <span
            className={cn(
                "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium",
                user.isDeleted || user.suspended
                    ? "bg-danger-bg text-danger"
                    : user.isActivated
                      ? "bg-brand-leaf/10 text-brand-leaf"
                      : "bg-muted text-muted-foreground",
            )}
        >
            <span className="size-1.5 rounded-full bg-current" />
            {t(
                user.isDeleted
                    ? "admin.deleted"
                    : user.suspended
                      ? "admin.suspended"
                      : user.isActivated
                        ? "admin.active"
                        : "admin.inactive",
            )}
        </span>
    );
}

export function UserRoles({ user }: { user: AdminUser }) {
    const { t } = useI18n();
    return user.roles.map((role) => t(`admin.${role}`)).join(", ") || "—";
}
