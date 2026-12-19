import { Laptop, MonitorSmartphone, Smartphone, Tablet } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ActiveSession } from "@/features/auth/api/auth.types";
import {
    useGetSessionsQuery,
    useLogoutEverywhereMutation,
    useRevokeSessionMutation,
} from "@/features/auth/api/authApi";
import { getApiError } from "@/shared/api/apiError";
import type { Translator } from "@/shared/i18n/en";
import { useI18n } from "@/shared/i18n/useI18n";
import { Button } from "@/shared/ui/button";
import { Dialog } from "@/shared/ui/dialog";

const deviceIcons = {
    DESKTOP: Laptop,
    MOBILE: Smartphone,
    TABLET: Tablet,
    UNKNOWN: MonitorSmartphone,
};

function deviceLabel({ browser, operatingSystem }: ActiveSession, t: Translator) {
    if (browser && operatingSystem) return t("sessions.device", { browser, os: operatingSystem });
    return browser || operatingSystem || t("sessions.unknown");
}

function SessionList({
    sessions,
    onSelect,
}: {
    sessions: ActiveSession[];
    onSelect: (session: ActiveSession) => void;
}) {
    const { t, locale } = useI18n();
    const [now, setNow] = useState(Date.now);
    useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), 60_000);
        return () => window.clearInterval(timer);
    }, []);
    const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
    const relative = new Intl.RelativeTimeFormat(locale);
    function activity(timestamp: string) {
        const minutes = Math.floor((now - Date.parse(timestamp)) / 60_000);
        if (minutes < 5) return t("sessions.recent");
        const when =
            minutes < 60
                ? relative.format(-minutes, "minute")
                : minutes < 1440
                  ? relative.format(-Math.floor(minutes / 60), "hour")
                  : relative.format(-Math.floor(minutes / 1440), "day");
        return t("sessions.lastActive", { when });
    }

    return (
        <ul className="divide-y divide-border rounded-xl border border-border">
            {sessions.map((session) => {
                const Icon = deviceIcons[session.deviceType ?? "UNKNOWN"];
                const label = deviceLabel(session, t);
                return (
                    <li
                        key={session.id}
                        className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-3 p-4 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center sm:p-5"
                    >
                        <span className="grid size-10 place-items-center rounded-lg bg-accent text-brand-leaf">
                            <Icon aria-hidden="true" size={20} />
                        </span>
                        <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                                <p className="break-words text-sm font-semibold">{label}</p>
                                {session.current && (
                                    <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-medium text-brand-leaf">
                                        {t("sessions.current")}
                                    </span>
                                )}
                            </div>
                            {session.lastActiveAt && (
                                <time
                                    className="block text-xs text-muted-foreground"
                                    dateTime={session.lastActiveAt}
                                    title={date.format(new Date(session.lastActiveAt))}
                                >
                                    {activity(session.lastActiveAt)}
                                </time>
                            )}
                            <time
                                className="block text-xs text-muted-foreground"
                                dateTime={session.createdAt}
                            >
                                {t("sessions.signedIn", {
                                    date: date.format(new Date(session.createdAt)),
                                })}
                            </time>
                        </div>
                        {!session.current && (
                            <Button
                                variant="secondary"
                                size="small"
                                className="col-start-2 justify-self-start sm:col-start-3"
                                aria-label={t("sessions.signOutDevice", { device: label })}
                                aria-description={t("sessions.signedIn", {
                                    date: date.format(new Date(session.createdAt)),
                                })}
                                onClick={() => onSelect(session)}
                            >
                                {t("home.signOut")}
                            </Button>
                        )}
                    </li>
                );
            })}
        </ul>
    );
}

export function SessionsSettings() {
    const { t } = useI18n();
    const list = useGetSessionsQuery(undefined, { refetchOnFocus: true, refetchOnReconnect: true });
    const [revoke, single] = useRevokeSessionMutation();
    const [logoutEverywhere, all] = useLogoutEverywhereMutation();
    const [target, setTarget] = useState<ActiveSession | "all" | null>(null);
    const [signedOut, setSignedOut] = useState<ActiveSession | null>(null);
    const mutation = target === "all" ? all : single;
    const feedback = useRef<HTMLParagraphElement>(null);

    const removed = signedOut && !list.data?.some(({ id }) => id === signedOut.id);
    useEffect(() => {
        // The dialog opener disappears after a successful revocation.
        if (removed) feedback.current?.focus();
    }, [removed]);

    function select(session: ActiveSession | "all") {
        setSignedOut(null);
        setTarget(session);
    }

    function close() {
        if (mutation.isLoading) return;
        mutation.reset();
        setTarget(null);
    }

    async function confirm() {
        if (!target || mutation.isLoading) return;
        if (target === "all") {
            await logoutEverywhere();
        } else {
            const result = await revoke(target.id);
            if ("data" in result) {
                setSignedOut(target);
                setTarget(null);
            }
        }
    }

    return (
        <section aria-labelledby="sessions-heading" className="space-y-5">
            <header>
                <h2 id="sessions-heading" className="font-display text-lg font-bold">
                    {t("settings.sessionsTab")}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">{t("sessions.intro")}</p>
            </header>
            {signedOut && (
                <p ref={feedback} tabIndex={-1} role="status" className="text-sm text-brand-leaf">
                    {t("sessions.signedOut", { device: deviceLabel(signedOut, t) })}
                </p>
            )}
            {list.isLoading ? (
                <p role="status" className="text-sm text-muted-foreground">
                    {t("sessions.loading")}
                </p>
            ) : list.isError ? (
                <div className="flex flex-wrap items-center gap-3">
                    <p role="alert" className="text-sm text-danger">
                        {t("sessions.loadError")}
                    </p>
                    <Button variant="secondary" size="small" onClick={() => list.refetch()}>
                        {t("session.retry")}
                    </Button>
                </div>
            ) : list.data?.length ? (
                <SessionList sessions={list.data} onSelect={select} />
            ) : (
                <p className="text-sm text-muted-foreground">{t("sessions.empty")}</p>
            )}
            <div className="flex flex-col gap-3 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-muted-foreground">{t("sessions.allDescription")}</p>
                <Button
                    variant="secondary"
                    className="shrink-0 border-danger-line text-danger hover:bg-danger-bg"
                    onClick={() => select("all")}
                >
                    {t("sessions.everywhere")}
                </Button>
            </div>
            {target && (
                <Dialog
                    alert
                    onClose={close}
                    title={t(target === "all" ? "sessions.confirmAll" : "sessions.confirmOne")}
                    description={
                        target === "all"
                            ? t("sessions.confirmAllBody")
                            : t("sessions.confirmOneBody", { device: deviceLabel(target, t) })
                    }
                >
                    {mutation.error && (
                        <p role="alert" className="mt-4 text-sm text-danger">
                            {getApiError(mutation.error, t).message}
                        </p>
                    )}
                    <div className="mt-6 flex flex-wrap justify-end gap-3">
                        <Button variant="secondary" onClick={close} disabled={mutation.isLoading}>
                            {t("sessions.cancel")}
                        </Button>
                        <Button
                            className="bg-destructive text-card hover:bg-destructive/85"
                            onClick={confirm}
                            disabled={mutation.isLoading}
                        >
                            {t(
                                mutation.isLoading
                                    ? "home.signingOut"
                                    : target === "all"
                                      ? "sessions.everywhere"
                                      : "home.signOut",
                            )}
                        </Button>
                    </div>
                </Dialog>
            )}
        </section>
    );
}
