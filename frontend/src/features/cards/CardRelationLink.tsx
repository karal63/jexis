import { ChevronRight, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { cardholderDetailsPath, cardholderName } from "@/features/cardholders/cardholderLabels";
import type { Card } from "./cardsApi";

export function CardRelationLink({
    accountId,
    card,
    relation,
    state,
    detail,
}: {
    accountId: string;
    card: Card;
    relation: "cardholder" | "wallet";
    state?: unknown;
    detail?: { label: string; icon: LucideIcon; canOpen: boolean; note?: ReactNode };
}) {
    const { cardHolder, treasuryAccount } = card;
    const cardholder = relation === "cardholder";
    const record = cardholder ? cardHolder : treasuryAccount;
    const name = cardholder && cardHolder.user ? cardholderName(cardHolder.user) : record.name;
    const deleted = cardholder ? card.cardholderDeleted : card.walletDeleted;
    const path = cardholder
        ? cardholderDetailsPath(accountId, record.id)
        : `/app/accounts/${accountId}/wallets/${record.id}`;
    if (detail) {
        const { icon: Icon, label, canOpen, note } = detail;
        const linked = canOpen && !deleted;
        return (
            <div className="relative flex items-center gap-3 py-4">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-leaf/10 text-brand-leaf">
                    <Icon aria-hidden="true" size={20} strokeWidth={1.7} />
                </span>
                <div className="min-w-0 flex-1 wrap-anywhere">
                    <p className="text-sm text-muted-foreground">{label}</p>
                    <p className="font-semibold">
                        {linked ? (
                            <Link
                                to={path}
                                state={state}
                                className="after:absolute after:inset-0 hover:text-brand-leaf focus-visible:outline-ring"
                            >
                                {name}
                            </Link>
                        ) : (
                            name
                        )}
                    </p>
                    {note && <p className="text-sm text-muted-foreground">{note}</p>}
                </div>
                {linked && (
                    <ChevronRight
                        aria-hidden="true"
                        className="shrink-0 text-muted-foreground"
                        size={18}
                    />
                )}
            </div>
        );
    }
    return deleted ? (
        name
    ) : (
        <Link
            to={path}
            state={state}
            className="font-medium text-brand-leaf underline-offset-4 hover:underline focus-visible:outline-ring"
        >
            {name}
        </Link>
    );
}
