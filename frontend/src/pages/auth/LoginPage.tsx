import { useInvitationReturn } from "@/features/invitations/useInvitationReturn";
import { useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAppSelector } from "@/app/hooks";
import { AuthLayout, LoginForm } from "@/features/auth";

// Only restore known internal routes. Search text and arbitrary return URLs are never accepted.
const id = "[a-f0-9-]{36}";
const adminReturn = new RegExp(
    `^/admin(?:/users(?:/${id})?|/companies(?:/${id}(?:/activity|/overview|/(?:members|invitations|subscriptions|invoices)(?:/${id})?)?)?)?/?$`,
    "i",
);

export default function LoginPage() {
    const { destination } = useInvitationReturn();
    const adminPath = useLocation().state?.adminPath;
    const afterLogin =
        typeof adminPath === "string" && adminReturn.test(adminPath) ? adminPath : destination;
    const authenticated = useAppSelector((state) => state.session.status === "authenticated");
    const [recovered, setRecovered] = useState(false);
    if (authenticated)
        return <Navigate to={recovered ? "/app/settings?tab=password" : afterLogin} replace />;
    return (
        <AuthLayout mode="login">
            <LoginForm onSuccess={(recovery) => setRecovered(!!recovery)} />
        </AuthLayout>
    );
}
