import { Link, type To } from "react-router-dom";
import { cn } from "@/shared/lib/utils";

export function RecordTabs({
    label,
    tabs,
    active,
    state,
}: {
    label: string;
    tabs: { id: string; label: string; to: To }[];
    active: string;
    state?: unknown;
}) {
    return (
        <nav aria-label={label} className="flex gap-4 overflow-x-auto border-b border-border">
            {tabs.map((tab) => (
                <Link
                    key={tab.id}
                    to={tab.to}
                    aria-current={tab.id === active ? "page" : undefined}
                    state={state}
                    className={cn(
                        "whitespace-nowrap border-b-2 px-1 py-2.5 text-sm font-semibold focus-visible:outline-ring",
                        tab.id === active
                            ? "border-brand-leaf text-brand-leaf"
                            : "border-transparent text-muted-foreground hover:text-foreground",
                    )}
                >
                    {tab.label}
                </Link>
            ))}
        </nav>
    );
}
