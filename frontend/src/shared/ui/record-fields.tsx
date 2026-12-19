import type { ReactNode } from "react";

export function RecordFields({ fields }: { fields: Record<string, ReactNode> }) {
    return (
        <dl className="grid gap-4 rounded-lg border bg-card p-5 sm:grid-cols-2 lg:grid-cols-3">
            {Object.entries(fields)
                .filter(([, field]) => field != null && field !== "")
                .map(([label, field]) => (
                    <div className="min-w-0" key={label}>
                        <dt className="text-sm text-muted-foreground">{label}</dt>
                        <dd className="mt-1 text-sm font-medium wrap-anywhere">{field}</dd>
                    </div>
                ))}
        </dl>
    );
}
