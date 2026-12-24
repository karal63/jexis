import * as Dialog from "@radix-ui/react-dialog";
import { Leaf, PanelLeft, X, Zap, type LucideIcon } from "lucide-react";
import {
    useId,
    useRef,
    useState,
    useSyncExternalStore,
    type ReactNode,
    type RefObject,
} from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { cn } from "@/shared/lib/utils";

export function WorkspaceNavbar({
    children,
    leading,
    actions,
}: {
    children: ReactNode;
    leading?: ReactNode;
    actions?: ReactNode;
}) {
    return (
        <header className="col-start-1 row-start-1 flex min-w-0 items-center justify-between gap-4 border-b px-4 py-2.5 sm:px-6 md:col-start-2">
            <div className="flex min-w-0 items-center gap-3">
                {leading}
                <div className="min-w-0 truncate text-sm font-semibold">{children}</div>
            </div>
            {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </header>
    );
}

export type WorkspaceLink = {
    to?: string;
    matchChildren?: boolean;
    label: string;
    icon: LucideIcon;
};

const sidebarItem = "flex min-h-10 items-center gap-2.5 rounded-md px-3 text-sm font-medium";

function subscribeToDesktop(callback: () => void) {
    const media = window.matchMedia("(min-width: 768px)");
    media.addEventListener("change", callback);
    return () => media.removeEventListener("change", callback);
}

function isDesktopViewport() {
    return window.matchMedia("(min-width: 768px)").matches;
}

export function WorkspaceSidebar({
    label,
    comingSoon,
    accountSwitcher,
    upgrade,
    groups,
    collapsed = false,
}: {
    label: string;
    comingSoon: string;
    accountSwitcher?: ReactNode;
    upgrade?: { to: string; label: string };
    groups: { label?: string; links: WorkspaceLink[] }[];
    collapsed?: boolean;
}) {
    return (
        <aside
            className={cn(
                "flex h-full flex-col bg-sidebar px-3 py-2 md:border-r md:py-4",
                collapsed ? "md:w-14 md:px-1.5" : "md:w-60",
            )}
        >
            <div
                className={cn(
                    "mb-6 hidden items-center gap-2 px-3 font-display text-xl font-bold tracking-[-.08em] md:flex",
                    collapsed && "md:justify-center md:px-0",
                )}
            >
                <span className="grid size-7 shrink-0 place-items-center rounded-[9px_9px_9px_3px] bg-brand-green text-primary-foreground">
                    <Leaf aria-hidden="true" size={15} />
                </span>
                <span className={cn(collapsed && "md:sr-only")}>jexis</span>
            </div>
            {accountSwitcher && <div className="mb-5">{accountSwitcher}</div>}
            <nav
                aria-label={label}
                className="min-h-0 flex-1 space-y-3 overflow-y-auto max-md:overscroll-contain md:space-y-5"
            >
                {groups.map(({ label, links }) => (
                    <div key={label}>
                        {label && (
                            <p
                                className={cn(
                                    "mb-1 px-3 text-xs font-medium text-muted-foreground",
                                    collapsed && "md:sr-only",
                                )}
                            >
                                {label}
                            </p>
                        )}
                        <ul aria-label={label} className="grid grid-cols-1 gap-1">
                            {links.map(({ to, label, icon: Icon, matchChildren }) => (
                                <li key={label}>
                                    {to ? (
                                        <NavLink
                                            to={to}
                                            end={!matchChildren}
                                            title={collapsed ? label : undefined}
                                            className={({ isActive }) =>
                                                cn(
                                                    sidebarItem,
                                                    collapsed && "md:justify-center md:px-0",
                                                    "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
                                                    isActive
                                                        ? "bg-[var(--sidebar-active)] text-[var(--sidebar-active-foreground)]"
                                                        : "text-muted-foreground hover:bg-accent hover:text-foreground",
                                                )
                                            }
                                        >
                                            <Icon
                                                aria-hidden="true"
                                                className="shrink-0"
                                                size={17}
                                            />
                                            <span
                                                className={cn(
                                                    "max-md:wrap-anywhere",
                                                    collapsed && "md:sr-only",
                                                )}
                                            >
                                                {label}
                                            </span>
                                        </NavLink>
                                    ) : (
                                        <span
                                            role="link"
                                            aria-disabled="true"
                                            title={`${label} · ${comingSoon}`}
                                            className={cn(
                                                sidebarItem,
                                                collapsed && "md:justify-center md:px-0",
                                                "cursor-default text-muted-foreground/80",
                                            )}
                                        >
                                            <Icon
                                                aria-hidden="true"
                                                className="shrink-0"
                                                size={17}
                                            />
                                            <span
                                                className={cn(
                                                    "max-md:wrap-anywhere",
                                                    collapsed && "md:sr-only",
                                                )}
                                            >
                                                {label}
                                            </span>
                                        </span>
                                    )}
                                </li>
                            ))}
                        </ul>
                    </div>
                ))}
            </nav>
            {upgrade && (
                <Link
                    to={upgrade.to}
                    className={cn(
                        "mt-4 flex min-h-10 w-full shrink-0 items-center justify-center gap-2 rounded-md bg-primary px-3 text-sm font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-brand-green-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                        collapsed && "md:px-0",
                    )}
                >
                    <Zap aria-hidden="true" size={16} />
                    <span className={cn(collapsed && "md:sr-only")}>{upgrade.label}</span>
                </Link>
            )}
        </aside>
    );
}

export function WorkspaceShell({
    navbar,
    navbarActions,
    sidebar,
    sidebarLabel,
    sidebarToggleLabel,
    sidebarCloseLabel,
    contentClassName,
    children,
}: {
    navbar: ReactNode;
    navbarActions?: ReactNode;
    sidebar: (collapsed: boolean, portalContainer?: RefObject<HTMLDivElement | null>) => ReactNode;
    sidebarLabel: string;
    sidebarToggleLabel: string;
    sidebarCloseLabel: string;
    contentClassName?: string;
    children: ReactNode;
}) {
    const [desktopExpanded, setDesktopExpanded] = useState(true);
    const sidebarId = useId();
    const drawer = useRef<HTMLDivElement>(null);
    const isDesktop = useSyncExternalStore(subscribeToDesktop, isDesktopViewport, () => false);
    const location = useLocation();
    const [openedAt, setOpenedAt] = useState<typeof location | null>(null);
    const mobileOpen = !isDesktop && openedAt === location;
    if (openedAt && !mobileOpen) setOpenedAt(null);

    const Toggle = isDesktop ? "button" : Dialog.Trigger;
    const desktopToggleProps = isDesktop
        ? {
              "aria-controls": sidebarId,
              "aria-expanded": desktopExpanded,
              onClick: () => setDesktopExpanded((expanded) => !expanded),
          }
        : {};

    return (
        <Dialog.Root open={mobileOpen} onOpenChange={(open) => setOpenedAt(open ? location : null)}>
            <div
                data-workspace-shell
                className={cn(
                    "grid h-dvh grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)] bg-background text-foreground transition-[grid-template-columns] duration-200 motion-reduce:transition-none",
                    desktopExpanded
                        ? "md:grid-cols-[15rem_minmax(0,1fr)]"
                        : "md:grid-cols-[3.5rem_minmax(0,1fr)]",
                )}
            >
                <WorkspaceNavbar
                    leading={
                        <Toggle
                            type="button"
                            aria-label={sidebarToggleLabel}
                            title={sidebarToggleLabel}
                            className="grid size-9 shrink-0 place-items-center rounded-md border text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                            {...desktopToggleProps}
                        >
                            <PanelLeft aria-hidden="true" size={17} />
                        </Toggle>
                    }
                    actions={navbarActions}
                >
                    {navbar}
                </WorkspaceNavbar>
                {isDesktop && (
                    <div
                        id={sidebarId}
                        className="col-start-1 row-span-2 row-start-1 min-h-0 overflow-hidden"
                    >
                        {sidebar(!desktopExpanded)}
                    </div>
                )}
                <main className="col-start-1 row-start-2 overflow-y-auto px-4 py-8 sm:px-6 md:col-start-2 lg:px-10 lg:py-12">
                    <div className={cn("mx-auto w-full max-w-6xl", contentClassName)}>
                        {children}
                    </div>
                </main>
            </div>
            {!isDesktop && (
                <Dialog.Portal>
                    <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50 motion-safe:animation-duration-200 motion-safe:fade-in motion-safe:fade-out motion-safe:data-[state=closed]:animate-out motion-safe:data-[state=open]:animate-in" />
                    <Dialog.Content
                        ref={drawer}
                        aria-describedby={undefined}
                        className="fixed inset-y-0 left-0 z-50 flex w-(--workspace-drawer-width) flex-col bg-sidebar text-foreground shadow-xl outline-none [--workspace-drawer-width:min(85vw,320px)] motion-safe:data-[state=closed]:animate-[workspace-drawer-out_200ms_ease-in_both] motion-safe:data-[state=open]:animate-[workspace-drawer-in_200ms_ease-out_both]"
                        onEscapeKeyDown={(event) => {
                            const activeDialog = document.activeElement?.closest('[role="dialog"]');
                            if (
                                activeDialog &&
                                activeDialog !== drawer.current &&
                                drawer.current?.contains(activeDialog)
                            ) {
                                event.preventDefault();
                            }
                        }}
                    >
                        <Dialog.Title className="sr-only">{sidebarLabel}</Dialog.Title>
                        <div className="flex shrink-0 justify-end px-3 pt-2">
                            <Dialog.Close
                                aria-label={sidebarCloseLabel}
                                className="grid size-10 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                            >
                                <X aria-hidden="true" size={20} />
                            </Dialog.Close>
                        </div>
                        <div className="min-h-0 flex-1">{sidebar(false, drawer)}</div>
                    </Dialog.Content>
                </Dialog.Portal>
            )}
        </Dialog.Root>
    );
}
