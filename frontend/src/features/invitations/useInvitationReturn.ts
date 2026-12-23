import { useSearchParams } from "react-router-dom";

// Keep the invitation across sign-in and signup without accepting an arbitrary return URL.
export function useInvitationReturn() {
    const [params] = useSearchParams();
    const id = params.get("invitation");
    if (!id || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id))
        return { suffix: "", destination: "/app" };
    return { suffix: `?invitation=${id}`, destination: `/invitations/${id}` };
}
