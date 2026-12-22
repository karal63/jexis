import { useInvitationReturn } from "@/features/invitations/useInvitationReturn";
import { useNavigate } from "react-router-dom";
import { AuthLayout, SignupForm } from "@/features/auth";
export default function SignupPage() {
    const { destination } = useInvitationReturn();
    const navigate = useNavigate();
    return (
        <AuthLayout mode="signup">
            <SignupForm onSuccess={() => navigate(destination, { replace: true })} />
        </AuthLayout>
    );
}
