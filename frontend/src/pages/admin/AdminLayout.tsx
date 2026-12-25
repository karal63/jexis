import {
    ArrowLeft,
    LayoutDashboard,
    Activity,
    Building2,
    CalendarClock,
    ReceiptText,
    Package,
    SlidersHorizontal,
    Leaf,
    LogOut,
    ShieldCheck,
    Users,
    type LucideIcon,
} from "lucide-react";
import { OperationsNotice } from "./Operations";
import { Link, NavLink, Outlet, useMatch } from "react-router-dom";
import { useAppSelector } from "@/app/hooks";
import { catalog, sections } from "@/features/admin/finance/catalog";
import GlobalSearch from "@/features/admin/GlobalSearch";
import { useAdminAccess } from "@/features/admin/access";
import { useLogoutMutation } from "@/features/auth";
import { getApiError } from "@/shared/api/apiError";
import { useI18n } from "@/shared/i18n/useI18n";
import { cn } from "@/shared/lib/utils";
import { LanguageSelect } from "@/shared/ui/language-select";
import { WorkspaceShell } from "@/shared/ui/workspace-shell";

function AdminSidebar({ collapsed }: { collapsed: boolean }) {
    const { t } = useI18n();
    const { can } = useAdminAccess();
    const user = useAppSelector((state) => state.session.user);
    const [logout, { isLoading, error }] = useLogoutMutation();
    const financeSections = sections.filter((section) => can(catalog[section].permission));

    function navigationLink(to: string, label: string, Icon: LucideIcon) {
        return (
            <NavLink
                key={to}
                to={to}
                title={collapsed ? label : undefined}
                className={({ isActive }) =>
                    cn(
                        "flex min-h-10 items-center gap-3 rounded-lg px-3 py-2",
                        collapsed && "justify-center px-0",
                        isActive
                            ? "bg-accent text-brand-leaf"
                            : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    )
                }
            >
                <Icon aria-hidden="true" size={17} className="shrink-0" />
                <span className={collapsed ? "sr-only" : "wrap-anywhere"}>{label}</span>
            </NavLink>
        );
    }

    return (
        <aside
            className={cn(
                "flex h-full flex-col gap-5 bg-sidebar px-3 py-2 md:border-r md:py-7",
                collapsed ? "md:w-14 md:px-1.5" : "md:w-60 md:px-5",
            )}
        >
            <div
                className={cn(
                    "flex flex-wrap items-center justify-between gap-2",
                    collapsed && "justify-center",
                )}
            >
                <Link
                    to="/admin"
                    className="flex items-center gap-2 font-display text-2xl font-extrabold tracking-tighter"
                >
                    <Leaf size={21} aria-hidden="true" className="text-brand-leaf" />
                    <span className={collapsed ? "sr-only" : undefined}>jexis</span>
                </Link>
                {!collapsed && (
                    <span className="rounded border border-border px-2 py-1 text-[10px] font-semibold tracking-wider uppercase">
                        {import.meta.env.MODE}
                    </span>
                )}
            </div>
            <nav
                aria-label={t("admin.title")}
                className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto overscroll-contain text-sm font-semibold"
            >
                {can("admin.analytics.read") &&
                    navigationLink("/admin/dashboard", t("analytics.title"), LayoutDashboard)}
                {can("admin.operations.read") &&
                    navigationLink("/admin/operations", t("operations.title"), Activity)}
                {can("admin.users.read") && navigationLink("/admin/users", t("admin.users"), Users)}
                {can("admin.companies.read") &&
                    navigationLink("/admin/companies", t("admin.companies"), Building2)}
                {can("admin.subscriptions.read") &&
                    navigationLink(
                        "/admin/subscriptions",
                        t("billing.allSubscriptions"),
                        CalendarClock,
                    )}
                {can("admin.invoices.read") &&
                    navigationLink("/admin/invoices", t("billing.allInvoices"), ReceiptText)}
                {can("admin.plans.read") &&
                    navigationLink("/admin/plans", t("billing.plans"), Package)}
                {can("admin.entitlements.read") &&
                    navigationLink(
                        "/admin/entitlements",
                        t("billing.definitions"),
                        SlidersHorizontal,
                    )}
                {financeSections.length > 0 && (
                    <div className="flex flex-col gap-1 border-y border-border py-2">
                        {financeSections.map((section) => {
                            const { icon, label } = catalog[section];
                            return navigationLink("/admin/" + section, t(label), icon);
                        })}
                    </div>
                )}
                {navigationLink("/app", t("admin.return"), ArrowLeft)}
            </nav>
            <div
                className={cn(
                    "flex items-center justify-between gap-3 border-t border-border pt-4",
                    collapsed && "justify-center",
                )}
            >
                {!collapsed && (
                    <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">
                            {user?.firstName} {user?.lastName}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">{user?.email}</p>
                    </div>
                )}
                <button
                    aria-label={t("home.signOut")}
                    title={t("home.signOut")}
                    className="rounded-md p-2 hover:bg-accent"
                    disabled={isLoading}
                    onClick={() => void logout()}
                >
                    <LogOut size={17} />
                </button>
            </div>
            {error && (
                <p role="alert" className="text-sm wrap-anywhere text-danger">
                    {getApiError(error, t).message}
                </p>
            )}
        </aside>
    );
}

export default function AdminLayout() {
    const monitoring = useMatch("/admin/operations");
    const { can } = useAdminAccess();
    const { t } = useI18n();
    return (
        <WorkspaceShell
            sidebarLabel={t("admin.title")}
            sidebarToggleLabel={t("accounts.toggleSidebar")}
            sidebarCloseLabel={t("accounts.closeSidebar")}
            sidebar={(collapsed) => <AdminSidebar collapsed={collapsed} />}
            navbar={
                <div className="flex items-center gap-2">
                    <ShieldCheck
                        aria-hidden="true"
                        size={17}
                        className="shrink-0 text-brand-leaf max-[360px]:hidden"
                    />
                    <span className="truncate">{t("admin.title")}</span>
                </div>
            }
            navbarActions={
                <>
                    {(can("admin.users.read") || can("admin.companies.read")) && <GlobalSearch />}
                    <LanguageSelect hideLabel />
                </>
            }
            contentClassName="max-w-[1360px]"
        >
            {can("admin.operations.read") && !monitoring && <OperationsNotice />}
            <Outlet />
        </WorkspaceShell>
    );
}
