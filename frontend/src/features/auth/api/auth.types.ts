export interface AuthUser {
    id: string;
    publicId?: string;
    firstName: string;
    lastName: string;
    email: string;
    phoneNumber: string | null;
    roles: string[];
    isActivated: boolean;
    createdAt: string;
    updatedAt: string;
}
export interface LoginRequest {
    email: string;
    password: string;
}
export interface SignupRequest extends LoginRequest {
    firstName: string;
    lastName: string;
    phoneNumber: string | null;
}

export interface ActiveSession {
    id: string;
    browser: string | null;
    operatingSystem: string | null;
    deviceType: "DESKTOP" | "MOBILE" | "TABLET" | "UNKNOWN" | null;
    createdAt: string;
    lastActiveAt: string | null;
    current: boolean;
}
