import type { Wallet } from "./walletsApi";

export function formatWalletBalance(wallet: Wallet, locale: string) {
    if (!Number.isSafeInteger(wallet.availableBalance)) return "—";

    // Keep cents exact for large balances within the API's safe integer range.
    const amount = BigInt(wallet.availableBalance);
    const absolute = amount < 0n ? -amount : amount;
    const remainder = (absolute % 100n).toString().padStart(2, "0");
    const decimal = `${amount < 0n ? "-" : ""}${absolute / 100n}.${remainder}` as `${number}`;
    return new Intl.NumberFormat(locale, { style: "currency", currency: wallet.currency }).format(
        decimal,
    );
}
