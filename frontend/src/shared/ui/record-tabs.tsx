import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Link, type To } from "react-router-dom";
import { cn } from "@/shared/lib/utils";

export function RecordTabs({
    label,
    tabs,
    active,
    state,
    compactOnMobile,
}: {
    label: string;
    tabs: { id: string; label: ReactNode; icon?: LucideIcon; to: To }[];
    active: string;
    state?: unknown;
    compactOnMobile?: boolean;
}) {
    return (
        <nav
            aria-label={label}
            className={cn(
                "flex gap-4 overflow-x-auto border-b border-border",
                compactOnMobile && "max-[490px]:justify-between max-[490px]:gap-1",
            )}
        >
            {tabs.map((tab) => (
                <Link
                    key={tab.id}
                    to={tab.to}
                    aria-current={tab.id === active ? "page" : undefined}
                    state={state}
                    className={cn(
                        "whitespace-nowrap border-b-2 px-1 py-2.5 text-sm font-semibold focus-visible:outline-ring",
                        tab.icon && "inline-flex items-center gap-2",
                        compactOnMobile && "max-[490px]:px-0 max-[365px]:text-xs",
                        compactOnMobile && tabs.length > 4 && "max-[420px]:text-xs",
                        tab.id === active
                            ? "border-brand-leaf text-brand-leaf"
                            : "border-transparent text-muted-foreground hover:text-foreground",
                    )}
                >
                    {tab.icon && <tab.icon aria-hidden="true" size={16} />}
                    {tab.label}
                </Link>
            ))}
        </nav>
    );
}
