import { lazy, Suspense, useCallback, useRef, useState, type ReactNode } from "react";
import { NotificationContext, type Notification } from "@/shared/lib/notifications";
import type { NotificationEntry } from "./notification-viewport";

const NotificationViewport = lazy(() => import("./notification-viewport"));

export function NotificationProvider({ children }: { children: ReactNode }) {
    const [notifications, setNotifications] = useState<NotificationEntry[]>([]);
    const nextId = useRef(0);

    const notify = useCallback((notification: Notification) => {
        const id = nextId.current++;
        setNotifications((current) => [...current, { ...notification, id }]);
    }, []);

    return (
        <NotificationContext.Provider value={notify}>
            {children}
            {notifications.length > 0 && (
                <Suspense fallback={null}>
                    <NotificationViewport
                        notifications={notifications}
                        onDismiss={(id) =>
                            setNotifications((current) =>
                                current.filter((entry) => entry.id !== id),
                            )
                        }
                    />
                </Suspense>
            )}
        </NotificationContext.Provider>
    );
}
