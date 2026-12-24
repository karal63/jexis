import type { Section } from "./catalog";

const scopeKeys: Record<Section, readonly string[]> = {
    wallets: [],
    "card-holders": [],
    "external-accounts": [],
    cards: ["walletId", "cardHolderId"],
    transactions: ["walletId", "cardId", "authorizationId"],
    authorizations: ["walletId", "cardId"],
    disputes: ["walletId", "transactionId"],
    transfers: ["walletId", "transactionId", "externalAccountId"],
    "financial-activity": ["walletId", "cardId", "authorizationId", "transactionId", "commandId"],
    reconciliation: [],
    "action-required": [],
};

export function financeScope(section: Section, params: URLSearchParams) {
    const scope: Record<string, string> = {};
    for (const key of ["accountId", ...scopeKeys[section]]) {
        const value = params.get(key);
        if (value) scope[key] = value;
    }
    return scope;
}

// Carry only known record identifiers across sign-in, never private search terms.
export function financeReturn(pathname: string, search: string) {
    const section = pathname.split("/")[2];
    if (!Object.hasOwn(scopeKeys, section)) return pathname;
    const scope = financeScope(section as Section, new URLSearchParams(search));
    const safe = new URLSearchParams();
    for (const [key, id] of Object.entries(scope)) {
        if (/^[a-f0-9-]{36}$/i.test(id)) safe.set(key, id);
    }
    return safe.size ? pathname + "?" + safe : pathname;
}
