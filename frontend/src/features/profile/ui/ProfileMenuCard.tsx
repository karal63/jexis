import { UserRound } from "lucide-react";
import type { ComponentType, ReactNode } from "react";
import { createPath, useLocation } from "react-router-dom";
import { useI18n } from "@/shared/i18n/useI18n";
import { Button } from "@/shared/ui/button";
import { useProfileIdentity } from "./profileMenu";

export function ProfileMenuCard({
    roleLabel,
    SettingsItem,
}: {
    roleLabel?: string;
    SettingsItem: ComponentType<{ asChild: boolean; children: ReactNode }>;
}) {
    const { user, fullName, initials } = useProfileIdentity();
    const { t } = useI18n();
    const location = useLocation();

    return (
        <div className="mb-1.5 rounded-lg border bg-muted/50 p-3">
            {user && (
                <div className="mb-3 flex items-start gap-3">
                    <span
                        aria-hidden="true"
                        className="grid size-10 shrink-0 place-items-center rounded-full bg-accent font-display text-sm font-bold text-brand-leaf"
                    >
                        {initials}
                    </span>
                    <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold wrap-anywhere">
                            {fullName || user.email}
                        </p>
                        {fullName && (
                            <p className="text-xs wrap-anywhere text-muted-foreground">
                                {user.email}
                            </p>
                        )}
                        {roleLabel && (
                            <p className="mt-1.5 inline-flex rounded-full bg-accent px-2 py-0.5 text-xs font-medium text-accent-foreground">
                                {roleLabel}
                            </p>
                        )}
                    </div>
                </div>
            )}
            <SettingsItem asChild>
                <Button
                    to="/app/settings"
                    state={{ from: createPath(location) }}
                    size="small"
                    variant="secondary"
                    className="w-full bg-popover"
                >
                    <UserRound aria-hidden="true" size={16} />
                    {t("accounts.userSettings")}
                </Button>
            </SettingsItem>
        </div>
    );
}
