import * as Menu from "@radix-ui/react-dropdown-menu";
import { Ellipsis, Menu as MenuIcon } from "lucide-react";
import { useRef, useSyncExternalStore, type ReactNode } from "react";
import { useI18n } from "@/shared/i18n/useI18n";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";

type RecordAction = {
    label: string;
    onSelect: () => void;
    icon: ReactNode;
    destructive?: boolean;
    overflow?: boolean;
    variant?: "primary" | "secondary" | "inverse";
    className?: string;
};

const inlineActionsQuery = "(min-width: 860px)";

function subscribeToInlineActions(callback: () => void) {
    const media = window.matchMedia(inlineActionsQuery);
    media.addEventListener("change", callback);
    return () => media.removeEventListener("change", callback);
}

function showInlineActions() {
    return window.matchMedia(inlineActionsQuery).matches;
}

function RecordActions({ actions }: { actions: RecordAction[] }) {
    const inline = useSyncExternalStore(subscribeToInlineActions, showInlineActions, () => false);
    const buttons = inline ? actions.filter((action) => !action.overflow) : [];
    const menu = inline ? actions.filter((action) => action.overflow) : actions;

    return (
        <div className="flex flex-wrap items-center gap-2">
            {buttons.map(({ label, onSelect, icon, variant, destructive, className }) => (
                <Button
                    key={label}
                    size="small"
                    variant={variant ?? "secondary"}
                    className={cn(
                        "min-h-8 gap-1.5 px-3 [&_svg]:shrink-0",
                        destructive && "border-danger-line text-danger",
                        className,
                    )}
                    onClick={onSelect}
                >
                    {icon}
                    {label}
                </Button>
            ))}
            {menu.length > 0 && <RecordActionMenu actions={menu} />}
        </div>
    );
}

function RecordActionMenu({ actions }: { actions: RecordAction[] }) {
    const { t } = useI18n();
    const Icon = actions.some((action) => action.overflow) ? Ellipsis : MenuIcon;
    const trigger = useRef<HTMLButtonElement>(null);
    const openingDialog = useRef(false);

    return (
        <Menu.Root modal={false}>
            <Menu.Trigger
                ref={trigger}
                aria-label={t("common.actions")}
                className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-md border text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring data-[state=open]:bg-accent min-[860px]:size-8"
            >
                <Icon aria-hidden="true" size={18} />
            </Menu.Trigger>
            <Menu.Portal>
                <Menu.Content
                    align="end"
                    sideOffset={4}
                    collisionPadding={8}
                    className="z-40 max-h-(--radix-dropdown-menu-content-available-height) min-w-48 max-w-(--radix-dropdown-menu-content-available-width) overflow-y-auto rounded-lg border bg-popover p-1 text-popover-foreground shadow-lg"
                    onCloseAutoFocus={(event) => {
                        if (openingDialog.current) event.preventDefault();
                        openingDialog.current = false;
                    }}
                >
                    {actions.map(({ label, onSelect, icon, destructive }) => (
                        <Menu.Item
                            key={label}
                            className={cn(
                                "flex min-h-10 cursor-pointer items-center gap-2 rounded-md px-3 text-sm wrap-anywhere outline-none data-highlighted:bg-accent [&_svg]:shrink-0",
                                destructive && "text-danger data-highlighted:bg-danger-bg",
                            )}
                            onSelect={() => {
                                openingDialog.current = true;
                                trigger.current?.focus({ preventScroll: true });
                                onSelect();
                            }}
                        >
                            {icon}
                            {label}
                        </Menu.Item>
                    ))}
                </Menu.Content>
            </Menu.Portal>
        </Menu.Root>
    );
}

export function RecordAvatar({
    user,
}: {
    user: { firstName: string; lastName: string; email: string };
}) {
    const { locale } = useI18n();
    const initials =
        [user.firstName, user.lastName].map((part) => part?.trim()[0]).join("") ||
        user.email[0] ||
        "?";
    return (
        <span
            aria-hidden="true"
            className="grid size-12 shrink-0 self-start place-items-center rounded-full bg-brand-leaf/10 font-display text-lg font-bold text-brand-leaf sm:size-14 sm:text-xl"
        >
            {initials.toLocaleUpperCase(locale)}
        </span>
    );
}

export function RecordHeader({
    title,
    avatar,
    badge,
    subtitle,
    actions,
}: {
    title: string;
    avatar?: ReactNode;
    badge?: ReactNode;
    subtitle?: ReactNode;
    actions: (RecordAction | false)[];
}) {
    const availableActions = actions.filter((action) => action !== false);

    return (
        <header
            className={cn(
                "flex justify-between min-[860px]:flex-wrap",
                subtitle ? "items-start gap-4" : "items-center gap-3",
            )}
        >
            <div className="flex min-w-0 items-center gap-3">
                {avatar}
                <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <h1 className="wrap-anywhere font-display text-2xl font-bold tracking-tight">
                            {title}
                        </h1>
                        {badge}
                    </div>
                    {subtitle && (
                        <p className="mt-1 text-sm wrap-anywhere text-muted-foreground">
                            {subtitle}
                        </p>
                    )}
                </div>
            </div>
            {availableActions.length > 0 && <RecordActions actions={availableActions} />}
        </header>
    );
}
