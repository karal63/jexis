import { useAccountPermissionsQuery } from "../api/accountsApi";
import type { AccountPermission } from "./account.types";

export function useAccountPermissions(accountId: string, revalidate = false) {
    const query = useAccountPermissionsQuery(accountId, {
        skip: !accountId,
        refetchOnMountOrArgChange: revalidate,
        refetchOnFocus: revalidate,
    });
    const status = query.error && "status" in query.error ? query.error.status : undefined;
    const denied = status === 403 || status === 404;
    const ready = !!query.currentData && !query.error;
    return {
        ...query,
        ready,
        denied,
        can: (permission: AccountPermission) => ready && query.currentData!.includes(permission),
    };
}
