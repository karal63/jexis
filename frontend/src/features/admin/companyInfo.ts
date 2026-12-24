import type { AdminUser } from "./user.types";

export type Company = {
    id: string;
    firstName: string | null;
    lastName: string | null;
    city: string | null;
    country: string | null;
    state: string | null;
    email: string | null;
    phone: string | null;
    connectAccountId: string;
    owner: AdminUser;
    isDeleted: boolean;
    createdAt: string;
    updatedAt: string | null;
    deletedAt: string | null;
};

export const linkStyle = "font-semibold text-brand-leaf wrap-anywhere hover:underline";
export const secondaryStyle = "mt-1 block text-xs wrap-anywhere text-muted-foreground";

export function companyName(company: Company) {
    return (
        [company.firstName, company.lastName].filter(Boolean).join(" ").trim() ||
        company.email ||
        company.connectAccountId
    );
}
