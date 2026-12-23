import { StepUpDialog } from "@/features/auth/ui/StepUpDialog";
import { useEffect, type ReactNode } from "react";
import { useCurrentUserQuery, sessionReceived } from "@/features/auth";
import { useAppDispatch, useAppSelector } from "../hooks";
import { SESSION_CHANNEL, sessionEnded, watchActivity } from "@/shared/api/sessionEvents";
import { Button } from "@/shared/ui/button";
import { PageLoader } from "@/shared/ui/page-loader";
import { useI18n } from "@/shared/i18n/useI18n";

export function SessionProvider({ children }: { children: ReactNode }) {
    const { t } = useI18n();
    const dispatch = useAppDispatch();
    const status = useAppSelector((state) => state.session.status);
    const { data, error, refetch } = useCurrentUserQuery(undefined, {
        skip: status !== "checking",
    });

    useEffect(() => {
        if (data && status === "checking") dispatch(sessionReceived(data));
    }, [data, status, dispatch]);

    useEffect(watchActivity, []);

    useEffect(() => {
        if (status === "anonymous" || typeof BroadcastChannel === "undefined") return;
        const channel = new BroadcastChannel(SESSION_CHANNEL);
        channel.onmessage = ({ data }) => {
            if (data === "signed-out") dispatch(sessionEnded());
        };
        return () => channel.close();
    }, [dispatch, status]);

    if (status === "checking" && !error) return <PageLoader label={t("session.checking")} />;

    if (status === "checking")
        return (
            <main className="grid min-h-screen place-content-center gap-4 bg-background p-6 text-foreground">
                <p role="alert">{t("session.checkFailed")}</p>
                <Button onClick={() => refetch()}>{t("session.retry")}</Button>
            </main>
        );
    return (
        <>
            {children}
            {status === "authenticated" && <StepUpDialog />}
        </>
    );
}
