import { Navigate, Route, Routes } from "react-router-dom";
import { useAppSelector } from "@/app/hooks";
import AdminGuard, { RequireAdminPermission } from "@/features/admin/AdminGuard";
import AdminLayout from "./AdminLayout";
import UsersDirectory from "./UsersDirectory";
import UserDetails from "./UserDetails";
import { AdminTableState } from "@/features/admin/AdminTable";

export default function AdminRoutes() {
    const generation = useAppSelector((state) => state.session.generation);
    return (
        <Routes>
            <Route element={<AdminGuard key={generation} />}>
                <Route element={<AdminLayout />}>
                    <Route index element={<Navigate to="users" replace />} />
                    <Route
                        path="users"
                        element={<RequireAdminPermission permission="admin.users.read" />}
                    >
                        <Route element={<AdminTableState />}>
                            <Route index element={<UsersDirectory />} />
                            <Route path=":userId" element={<UserDetails />} />
                        </Route>
                    </Route>
                    <Route path="*" element={<Navigate to="/admin" replace />} />
                </Route>
            </Route>
        </Routes>
    );
}
