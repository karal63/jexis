import * as Menu from "@radix-ui/react-dropdown-menu";
import { Building2, Check, Ellipsis, LogOut, Monitor, Moon, Settings, Sun } from "lucide-react";
import { createPath, Link, useLocation } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "@/app/hooks";
import { useLogoutMutation } from "@/features/auth";
import { setTheme } from "@/features/theme/store/themeSlice";
import { getApiError } from "@/shared/api/apiError";
import { useI18n } from "@/shared/i18n/useI18n";
import { cn } from "@/shared/lib/utils";

const itemClass =
    "flex min-h-10 cursor-pointer items-center gap-2.5 rounded-md px-3 text-sm outline-none data-highlighted:bg-accent data-disabled:opacity-50";
const themes = [
    ["system", Monitor],
    ["light", Sun],
    ["dark", Moon],
] as const;

export default function AdminProfileMenu({ collapsed }: { collapsed: boolean }) {
    const { t } = useI18n();
    const location = useLocation();
    const dispatch = useAppDispatch();
    const user = useAppSelector((state) => state.session.user);
    const theme = useAppSelector((state) => state.theme.theme);
    const [logout, { isLoading, error }] = useLogoutMutation();
    const identity = (
        <span className="flex min-w-0 flex-1 flex-col text-left">
            <span className="truncate text-sm font-semibold">
                {user?.firstName} {user?.lastName}
            </span>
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
                    className="z-50 max-h-(--radix-dropdown-menu-content-available-height) w-56 max-w-(--radix-dropdown-menu-content-available-width) overflow-y-auto rounded-xl border bg-popover p-1 text-popover-foreground shadow-xl"
                >
                    {collapsed && (
                        <Menu.Label className="mb-1 border-b px-3 py-2">{identity}</Menu.Label>
                    )}
                    <Menu.Item asChild className={itemClass}>
                        <Link to="/app/settings" state={{ from: createPath(location) }}>
                            <Settings aria-hidden="true" size={16} />
                            {t("settings.title")}
                        </Link>
                    </Menu.Item>
                    <Menu.Item asChild className={itemClass}>
                        <Link to="/app/accounts">
                            <Building2 aria-hidden="true" size={16} />
                            {t("accounts.allAccounts")}
                        </Link>
                    </Menu.Item>
                    <Menu.Separator className="my-1 border-t" />
                    <Menu.Label className="px-3 py-1 text-xs font-medium text-muted-foreground">
                        {t("accounts.theme")}
                    </Menu.Label>
                    <Menu.RadioGroup value={theme} aria-label={t("accounts.theme")}>
                        {themes.map(([value, Icon]) => (
                            <Menu.RadioItem
                                key={value}
                                value={value}
                                className={cn(
                                    itemClass,
                                    "data-[state=checked]:font-semibold data-[state=checked]:text-brand-leaf",
                                )}
                                onSelect={() => dispatch(setTheme(value))}
                            >
                                <Icon aria-hidden="true" size={16} />
                                {t(`home.${value}`)}
                                <Menu.ItemIndicator className="ml-auto">
                                    <Check aria-hidden="true" size={16} />
                                </Menu.ItemIndicator>
                            </Menu.RadioItem>
                        ))}
                    </Menu.RadioGroup>
                    <Menu.Separator className="my-1 border-t" />
                    {error && (
                        <p role="alert" className="px-3 py-1 text-xs wrap-anywhere text-danger">
                            {getApiError(error, t).message}
                        </p>
                    )}
                    <Menu.Item
                        className={cn(itemClass, "text-danger data-highlighted:bg-danger-bg")}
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
