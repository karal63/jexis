export const roles = ["USER", "MODERATOR", "ADMIN"] as const;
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
