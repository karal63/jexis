export const staffRoles = [
    "ADMIN",
    "ACCESS_MANAGER",
    "SUPPORT",
    "FINANCE",
    "RISK",
    "OPERATIONS",
    "AUDITOR",
] as const;
export type StaffRole = (typeof staffRoles)[number];
export const roles = ["USER", "MODERATOR", ...staffRoles] as const;
export type AdminUser = {
    id: string;
    publicId: string;
    firstName: string;
    lastName: string;
    email: string;
    phoneNumber: string | null;
    roles: (typeof roles)[number][];
    isActivated: boolean;
    suspended: boolean;
    isDeleted: boolean;
    createdAt: string;
    updatedAt: string | null;
    deletedAt: string | null;
};
