import { useInvitationReturn } from "@/features/invitations/useInvitationReturn";
import { useState } from "react";
import { Navigate } from "react-router-dom";
import { useAppSelector } from "@/app/hooks";
import { AuthLayout, LoginForm } from "@/features/auth";

export default function LoginPage() {
    const { destination } = useInvitationReturn();
    const authenticated = useAppSelector((state) => state.session.status === "authenticated");
    const [recovered, setRecovered] = useState(false);
    if (authenticated)
        return <Navigate to={recovered ? "/app/settings?tab=password" : destination} replace />;
    return (
        <AuthLayout mode="login">
            <LoginForm onSuccess={(recovery) => setRecovered(!!recovery)} />
        </AuthLayout>
    );
}
