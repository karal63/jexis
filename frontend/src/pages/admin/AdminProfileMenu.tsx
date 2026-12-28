import { staffRoles } from "@/features/admin/user.types";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { ArrowLeft, Check, ChevronRight, Ellipsis, LogOut, SunMoon } from "lucide-react";
import { Link } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "@/app/hooks";
import { useLogoutMutation } from "@/features/auth";
import { ProfileMenuCard } from "@/features/profile/ui/ProfileMenuCard";
import { profileMenuStyles, useProfileIdentity } from "@/features/profile/ui/profileMenu";
import { setTheme } from "@/features/theme/store/themeSlice";
import { getApiError } from "@/shared/api/apiError";
import { useI18n } from "@/shared/i18n/useI18n";
import { cn } from "@/shared/lib/utils";

const itemClass = cn(
    profileMenuStyles.item,
    "cursor-pointer data-highlighted:bg-accent data-disabled:opacity-50",
);

export default function AdminProfileMenu({ collapsed }: { collapsed: boolean }) {
    const { t } = useI18n();
    const dispatch = useAppDispatch();
    const { user, fullName } = useProfileIdentity();
    const role = staffRoles
        .filter((key) => user?.roles.includes(key))
        .map((key) => t(`admin.${key}`))
        .join(", ");
    const theme = useAppSelector((state) => state.theme.theme);
    const [logout, { isLoading, error }] = useLogoutMutation();
    const identity = (
        <span className="flex min-w-0 flex-1 flex-col text-left">
            <span className="truncate text-sm font-semibold">{fullName}</span>
            <span className="truncate text-xs text-muted-foreground">{user?.email}</span>
        </span>
    );

    return (
        <Menu.Root>
            <Menu.Trigger
                aria-label={t("accounts.profileMenu")}
                title={t("accounts.profileMenu")}
                className={cn(
                    "flex min-h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-lg py-2 hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring data-[state=open]:bg-accent",
                    !collapsed && "px-2",
                )}
            >
                {!collapsed && identity}
                <Ellipsis aria-hidden="true" size={19} className="shrink-0" />
            </Menu.Trigger>
            <Menu.Portal>
                <Menu.Content
                    aria-label={t("accounts.profileMenu")}
                    side="top"
                    align="center"
                    sideOffset={6}
                    collisionPadding={8}
                    className={cn(
                        profileMenuStyles.panel,
                        "max-h-(--radix-dropdown-menu-content-available-height) overflow-y-auto motion-safe:slide-in-from-bottom-2",
                    )}
                >
                    <ProfileMenuCard roleLabel={role} SettingsItem={Menu.Item} />
                    <Menu.Separator className={profileMenuStyles.separator} />
                    <Menu.Sub>
                        <Menu.SubTrigger className={cn(itemClass, "data-[state=open]:bg-accent")}>
                            <SunMoon aria-hidden="true" size={16} />
                            <span className="flex-1">{t("accounts.theme")}</span>
                            <ChevronRight aria-hidden="true" size={14} />
                        </Menu.SubTrigger>
                        <Menu.Portal>
                            <Menu.SubContent
                                aria-label={t("accounts.theme")}
                                collisionPadding={8}
                                className={cn(
                                    profileMenuStyles.themes,
                                    "z-50 text-popover-foreground max-sm:data-[side=right]:-translate-x-full max-sm:data-[side=left]:translate-x-full",
                                )}
                            >
                                <Menu.RadioGroup value={theme}>
                                    {(["system", "light", "dark"] as const).map((value) => (
                                        <Menu.RadioItem
                                            key={value}
                                            value={value}
                                            className={cn(itemClass, "gap-2")}
                                            onSelect={() => dispatch(setTheme(value))}
                                        >
                                            <span className="flex-1">{t(`home.${value}`)}</span>
                                            <Menu.ItemIndicator>
                                                <Check aria-hidden="true" size={15} />
                                            </Menu.ItemIndicator>
                                        </Menu.RadioItem>
                                    ))}
                                </Menu.RadioGroup>
                            </Menu.SubContent>
                        </Menu.Portal>
                    </Menu.Sub>
                    <Menu.Separator className={profileMenuStyles.separator} />
                    <Menu.Item asChild className={itemClass}>
                        <Link to="/app/accounts">
                            <ArrowLeft aria-hidden="true" size={16} />
                            {t("accounts.allAccounts")}
                        </Link>
                    </Menu.Item>
                    <Menu.Separator className={profileMenuStyles.separator} />
                    {error && (
                        <p role="alert" className="px-3 py-1 text-xs wrap-anywhere text-danger">
                            {getApiError(error, t).message}
                        </p>
                    )}
                    <Menu.Item
                        className={itemClass}
                        disabled={isLoading}
                        onSelect={(event) => {
                            event.preventDefault();
                            void logout();
                        }}
                    >
                        <LogOut aria-hidden="true" size={16} />
                        {t(isLoading ? "home.signingOut" : "home.signOut")}
                    </Menu.Item>
                </Menu.Content>
            </Menu.Portal>
        </Menu.Root>
    );
}
