import type { ReactNode } from "react";

export function RecordHeader({ title, children }: { title: string; children?: ReactNode }) {
    return (
        <header className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="wrap-anywhere font-display text-2xl font-bold tracking-tight">
                {title}
            </h1>
            {children && <div className="flex flex-wrap gap-2">{children}</div>}
        </header>
    );
}
