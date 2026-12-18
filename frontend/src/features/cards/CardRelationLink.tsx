import { Link } from "react-router-dom";
import { cardholderDetailsPath, cardholderName } from "@/features/cardholders/cardholderLabels";
import type { Card } from "./cardsApi";

export function CardRelationLink({
    accountId,
    card,
    relation,
    state,
}: {
    accountId: string;
    card: Card;
    relation: "cardholder" | "wallet";
    state?: unknown;
}) {
    const { cardHolder, treasuryAccount } = card;
    const cardholder = relation === "cardholder";
    const record = cardholder ? cardHolder : treasuryAccount;
    const name = cardholder && cardHolder.user ? cardholderName(cardHolder.user) : record.name;
    const deleted = cardholder ? card.cardholderDeleted : card.walletDeleted;
    const path = cardholder
        ? cardholderDetailsPath(accountId, record.id)
        : `/app/accounts/${accountId}/wallets/${record.id}`;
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
