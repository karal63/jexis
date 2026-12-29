import { Headset } from "lucide-react";
import { Link } from "react-router-dom";
import { useI18n } from "@/shared/i18n/useI18n";
import { directory, useTicketAlerts } from "./ticketApi";

export function SupportLink({ agent = false }: { agent?: boolean }) {
    const { t } = useI18n();
    const alerts = useTicketAlerts(agent);
    const unread = alerts?.unread ?? 0;
    const available = alerts?.unassigned ?? 0;
    const filter = agent ? "?queue=mine&unread=true" : "?unread=true";
    const label = [
        t(agent ? "tickets.inbox" : "tickets.title"),
        unread > 0 && t("tickets.unreadCount", { count: unread }),
        available > 0 && t("tickets.available", { count: available }),
    ]
        .filter(Boolean)
        .join(" · ");
    return (
        <Link
            to={directory(agent) + (unread > 0 ? filter : "")}
            aria-label={label}
            title={label}
            className="relative grid size-9 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
        >
            <Headset size={18} aria-hidden />
            <span aria-live="polite" className="sr-only">
                {label}
            </span>
            {(unread > 0 || available > 0) && (
                <span
                    aria-hidden
                    className="absolute -top-1 -right-1 min-w-4 rounded-full bg-brand-green px-1 text-center text-[10px] font-bold text-primary-foreground"
                >
                    {unread || available}
                </span>
            )}
        </Link>
    );
}
