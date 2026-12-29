import { useI18n } from "@/shared/i18n/useI18n";
import {
    StaffDetails,
    StaffDirectory,
    StaffHistory,
    StaffLookup,
    StaffMatrix,
} from "@/features/admin/staff/Staff";
import { Navigate, Route, Routes } from "react-router-dom";
import { useAppSelector } from "@/app/hooks";
import AdminGuard, { RequireAdminPermission } from "@/features/admin/AdminGuard";
import { catalog, sections } from "@/features/admin/finance/catalog";
import { useAdminAccess } from "@/features/admin/access";
import Operations from "./Operations";
import { lazy } from "react";
import Billing from "./Billing";
import { billingSections } from "@/features/admin/billing/sections";
import Finance from "./Finance";
import AdminLayout from "./AdminLayout";
import CompaniesDirectory from "./CompaniesDirectory";
import CompanyDetails from "./CompanyDetails";
import UsersDirectory from "./UsersDirectory";
import UserDetails from "./UserDetails";
import { AdminTableState } from "@/features/admin/AdminTable";

const Tickets = lazy(() => import("@/features/support/Tickets"));
const Analytics = lazy(() => import("./Analytics"));

function AdminHome() {
    const { can } = useAdminAccess();
    const { t } = useI18n();
    if (can("admin.analytics.read")) return <Navigate to="dashboard" replace />;
    if (can("admin.tickets.queue")) return <Navigate to="tickets" replace />;
    if (can("admin.operations.read")) return <Navigate to="operations" replace />;
    if (can("admin.users.read")) return <Navigate to="users" replace />;
    if (can("admin.staff.read")) return <Navigate to="staff" replace />;
    if (can("admin.staff.history.read")) return <Navigate to="staff/history" replace />;
    if (can("admin.subscriptions.read")) return <Navigate to="subscriptions" replace />;
    if (can("admin.disputes.read")) return <Navigate to="disputes" replace />;
    return (
        <p role="status" className="p-6 text-muted-foreground">
            {t("admin.noModules")}
        </p>
    );
}

export default function AdminRoutes() {
    const generation = useAppSelector((state) => state.session.generation);
    return (
        <Routes>
            <Route element={<AdminGuard key={generation} />}>
                <Route element={<AdminLayout />}>
                    <Route index element={<AdminHome />} />
                    <Route element={<RequireAdminPermission permission="admin.tickets.queue" />}>
                        <Route path="tickets" element={<Tickets agent />} />
                        <Route element={<RequireAdminPermission permission="admin.tickets.read" />}>
                            <Route path="tickets/:ticketId" element={<Tickets agent />} />
                        </Route>
                    </Route>
                    <Route path="staff">
                        <Route
                            element={
                                <RequireAdminPermission permission="admin.staff.history.read" />
                            }
                        >
                            <Route path="history" element={<StaffHistory />} />
                        </Route>
                        <Route element={<RequireAdminPermission permission="admin.staff.read" />}>
                            <Route element={<AdminTableState key="staff" />}>
                                <Route index element={<StaffDirectory />} />
                                <Route path="roles" element={<StaffMatrix />} />
                                <Route path=":userId" element={<StaffDetails />} />
                                <Route
                                    element={
                                        <RequireAdminPermission permission="admin.staff.manage" />
                                    }
                                >
                                    <Route path="new" element={<StaffLookup />} />
                                </Route>
                            </Route>
                        </Route>
                    </Route>
                    <Route element={<RequireAdminPermission permission="admin.operations.read" />}>
                        <Route path="operations" element={<Operations />} />
                    </Route>
                    <Route element={<RequireAdminPermission permission="admin.analytics.read" />}>
                        <Route path="dashboard" element={<Analytics />} />
                    </Route>
                    <Route
                        path="users"
                        element={<RequireAdminPermission permission="admin.users.read" />}
                    >
                        <Route element={<AdminTableState key="users" />}>
                            <Route index element={<UsersDirectory />} />
                            <Route path=":userId" element={<UserDetails />} />
                        </Route>
                    </Route>
                    <Route
                        path="companies"
                        element={<RequireAdminPermission permission="admin.companies.read" />}
                    >
                        <Route element={<AdminTableState key="companies" />}>
                            <Route index element={<CompaniesDirectory />} />
                            <Route
                                path=":companyId/:section?/:recordId?"
                                element={<CompanyDetails />}
                            />
                        </Route>
                    </Route>
                    {(Object.keys(billingSections) as (keyof typeof billingSections)[]).map(
                        (section) => (
                            <Route
                                key={section}
                                path={section}
                                element={
                                    <RequireAdminPermission
                                        permission={billingSections[section].permission}
                                    />
                                }
                            >
                                <Route element={<AdminTableState key={section} />}>
                                    <Route index element={<Billing section={section} />} />
                                    {section !== "entitlements" && (
                                        <Route
                                            path=":billingId"
                                            element={<Billing section={section} />}
                                        />
                                    )}
                                </Route>
                            </Route>
                        ),
                    )}
                    {sections.map((section) => (
                        <Route
                            key={section}
                            path={section}
                            element={
                                <RequireAdminPermission permission={catalog[section].permission} />
                            }
                        >
                            <Route element={<AdminTableState key={section} />}>
                                <Route index element={<Finance section={section} />} />
                                {section !== "financial-activity" &&
                                    section !== "action-required" &&
                                    section !== "reconciliation" && (
                                        <Route
                                            path=":financialId"
                                            element={<Finance section={section} />}
                                        />
                                    )}
                            </Route>
                        </Route>
                    ))}
                    <Route path="*" element={<Navigate to="/admin" replace />} />
                </Route>
            </Route>
        </Routes>
    );
}
