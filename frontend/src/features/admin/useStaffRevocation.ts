import { useEffect } from "react";
import { useAppDispatch } from "@/app/hooks";
import { sessionEnded } from "@/shared/api/sessionEvents";
import { env } from "@/shared/config/env";

// A push clears mounted staff data on commit. Permission polling remains the fallback
// for proxies without streaming support and connections to a different replica.
export function useStaffRevocation(enabled: boolean, refetch: () => unknown) {
    const dispatch = useAppDispatch();
    useEffect(() => {
        if (!enabled || typeof EventSource === "undefined") return;
        const stream = new EventSource(env.apiUrl.replace(/\/$/, "") + "/admin/access-events", {
            withCredentials: true,
        });
        const revoked = () => {
            stream.close();
            dispatch(sessionEnded());
        };
        stream.addEventListener("revoked", revoked);
        stream.onerror = () => {
            if (stream.readyState === EventSource.CLOSED) refetch();
        };
        return () => {
            stream.removeEventListener("revoked", revoked);
            stream.onerror = null;
            stream.close();
        };
    }, [dispatch, enabled, refetch]);
}
