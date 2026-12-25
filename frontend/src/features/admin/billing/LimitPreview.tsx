import { useI18n } from "@/shared/i18n/useI18n";
import { useAdminRead } from "../access";
import { ReadState } from "../company";

const keys = {
    CARDS: "max_cards",
    WALLETS: "max_wallets",
    MEMBERS: "max_members",
    CARDHOLDERS: "max_members",
} as const;
type Usage = { resource: keyof typeof keys; decision: { used: number } };

export function LimitPreview({
    accountId,
    values,
}: {
    accountId: string;
    values: Record<string, string>;
}) {
    const { t } = useI18n();
    const result = useAdminRead<Usage[]>("/admin/accounts/" + accountId + "/limits");
    if (!result.currentData) return <ReadState {...result} />;
    return (
        <div className="space-y-2 rounded-lg bg-muted p-3" aria-live="polite">
            <h3 className="font-medium">{t("billing.preview")}</h3>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {result.currentData.map(({ resource, decision }) => {
                    const limit = values[keys[resource]];
                    const valid =
                        limit && /^\d+$/.test(limit) && BigInt(limit) <= 9223372036854775807n;
                    const blocked = !valid || BigInt(decision.used) >= BigInt(limit);
                    return (
                        <div key={resource}>
                            <p>{t(`admin.${resource}`)}</p>
                            <strong>
                                {decision.used} / {valid ? limit : "—"}
                            </strong>
                            {blocked && (
                                <p className="text-xs text-danger">
                                    {t(valid ? "billing.blocked" : "admin.LIMIT_NOT_CONFIGURED")}
                                </p>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
