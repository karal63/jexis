import type { Translator } from "@/shared/i18n/en";
import type { AssignableRole, MemberRole } from "./membersApi";

export const assignableRoles: AssignableRole[] = ["MEMBER", "ADMIN"];
export const memberRoles: MemberRole[] = ["OWNER", "ADMIN", "MEMBER"];

export function roleLabel(t: Translator, role: MemberRole) {
    return t(`team.role.${role}`);
}
