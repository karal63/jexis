import type { Translator } from "@/shared/i18n/en";
import type { Cardholder, CardholderStatus } from "./cardholdersApi";

export function cardholderName(user: Cardholder["user"]) {
    return [user.firstName, user.lastName].filter(Boolean).join(" ").trim() || user.email;
}

export function cardholderStatusLabel(t: Translator, status: CardholderStatus) {
    return t(`cardholders.status.${status}`);
}

export function cardholdersDirectory(accountId: string, search?: unknown) {
    const suffix = typeof search === "string" && search.startsWith("?") ? search : "";
    return `/app/accounts/${accountId}/cardholders${suffix}`;
}

export function cardholderDetailsPath(accountId: string, cardholderId: string, walletId?: string) {
    const search = walletId ? `?${new URLSearchParams({ walletId })}` : "";
    return `${cardholdersDirectory(accountId)}/${cardholderId}${search}`;
}
