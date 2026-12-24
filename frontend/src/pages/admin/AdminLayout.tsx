import { ArrowLeft, Building2, Leaf, LogOut, ShieldCheck, Users } from "lucide-react";
import { Link, NavLink, Outlet } from "react-router-dom";
import { useAppSelector } from "@/app/hooks";
import { catalog, sections } from "@/features/admin/finance/catalog";
import GlobalSearch from "@/features/admin/GlobalSearch";
import { useAdminAccess } from "@/features/admin/access";
import { useLogoutMutation } from "@/features/auth";
import { getApiError } from "@/shared/api/apiError";
import { useI18n } from "@/shared/i18n/useI18n";
import { LanguageSelect } from "@/shared/ui/language-select";

function navigationStyle({ isActive }: { isActive: boolean }) {
    return (
        "flex items-center gap-3 rounded-lg px-3 py-2.5 " +
        (isActive
            ? "bg-accent text-brand-leaf"
            : "text-muted-foreground hover:bg-muted hover:text-foreground")
    );
}

function AdminSidebar() {
    const { t } = useI18n();
    const { can } = useAdminAccess();
    const user = useAppSelector((state) => state.session.user);
    const [logout, { isLoading, error }] = useLogoutMutation();
    return (
        <aside className="flex flex-col gap-5 border-b border-border bg-card px-5 py-5 lg:sticky lg:top-0 lg:h-dvh lg:gap-5 lg:overflow-y-auto lg:border-r lg:border-b-0 lg:py-7">
            <div className="flex items-center justify-between gap-3">
                <Link
                    to="/admin"
                    className="flex items-center gap-2 font-display text-2xl font-extrabold tracking-tighter"
                >
                    <Leaf size={21} aria-hidden="true" className="text-brand-leaf" /> jexis
                </Link>
                <span className="rounded border border-border px-2 py-1 text-[10px] font-semibold tracking-wider uppercase">
                    {import.meta.env.MODE}
                </span>
            </div>
            <nav
                aria-label={t("admin.title")}
                className="flex flex-wrap items-center gap-1 text-sm font-semibold lg:flex-col lg:items-stretch"
            >
                {can("admin.users.read") && (
                    <NavLink to="/admin/users" className={navigationStyle}>
                        <Users aria-hidden="true" size={17} /> {t("admin.users")}
                    </NavLink>
                )}
                {can("admin.companies.read") && (
                    <NavLink to="/admin/companies" className={navigationStyle}>
                        <Building2 aria-hidden="true" size={17} /> {t("admin.companies")}
                    </NavLink>
                )}
                {sections.some((section) => can(catalog[section].permission)) && (
                    <div className="flex w-full gap-1 overflow-x-auto border-y border-border py-2 lg:flex-col lg:overflow-visible">
                        {sections.map((section) => {
                            const { permission, icon: Icon, label } = catalog[section];
                            return (
                                can(permission) && (
                                    <NavLink
                                        key={section}
                                        to={"/admin/" + section}
                                        className={(state) =>
                                            navigationStyle(state) + " shrink-0 py-2"
                                        }
                                    >
                                        <Icon size={17} aria-hidden="true" />
                                        {t(label)}
                                    </NavLink>
                                )
                            );
                        })}
                    </div>
                )}
                <Link
                    to="/app"
                    className="flex items-center gap-3 px-3 py-2.5 text-muted-foreground hover:text-foreground"
                >
                    <ArrowLeft size={17} aria-hidden="true" />
                    {t("admin.return")}
                </Link>
            </nav>
            <div className="mt-auto flex items-center justify-between gap-3 border-t border-border pt-4">
                <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">
                        {user?.firstName} {user?.lastName}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">{user?.email}</p>
                </div>
                <button
                    aria-label={t("home.signOut")}
                    className="rounded-md p-2 hover:bg-accent"
                    disabled={isLoading}
                    onClick={() => void logout()}
                >
                    <LogOut size={17} />
                </button>
            </div>
            {error && (
                <p role="alert" className="text-sm text-danger">
                    {getApiError(error, t).message}
                </p>
            )}
        </aside>
    );
}

export default function AdminLayout() {
    const { can } = useAdminAccess();
    const { t } = useI18n();
    return (
        <div className="min-h-dvh bg-background text-foreground lg:grid lg:grid-cols-[244px_minmax(0,1fr)]">
            <AdminSidebar />
            <div className="min-w-0">
                <header className="flex items-center justify-between border-b border-border px-5 py-4 sm:px-8">
                    <div className="flex items-center gap-2 text-sm font-semibold">
                        <ShieldCheck aria-hidden="true" size={17} className="text-brand-leaf" />
                        {t("admin.title")}
                    </div>
                    <div className="flex items-center gap-2 sm:gap-4">
                        {(can("admin.users.read") || can("admin.companies.read")) && (
                            <GlobalSearch />
                        )}
                        <LanguageSelect hideLabel />
                    </div>
                </header>
                <main className="mx-auto max-w-[1360px] px-5 py-8 sm:px-8 lg:py-10">
                    <Outlet />
                </main>
            </div>
        </div>
    );
}
