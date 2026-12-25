export const billingSections = {
    subscriptions: { permission: "admin.subscriptions.read", label: "admin.subscriptions" },
    invoices: { permission: "admin.invoices.read", label: "invoices.title" },
    plans: { permission: "admin.plans.read", label: "billing.plans" },
    entitlements: { permission: "admin.entitlements.read", label: "billing.definitions" },
} as const;
