import { createContext, useContext } from "react";

export interface Notification {
    message: string;
    tone?: "info" | "success" | "error";
}

export const NotificationContext = createContext<((notification: Notification) => void) | null>(
    null,
);

export function useNotify() {
    const notify = useContext(NotificationContext);
    if (!notify) throw new Error("useNotify requires a NotificationProvider");
    return notify;
}
