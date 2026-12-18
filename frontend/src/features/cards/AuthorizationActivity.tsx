import { ArrowRight, Check, CircleMinus, Clock3, Snowflake, Undo2, X } from "lucide-react";
import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAccountPermissions } from "@/features/accounts";
import { useRecordFormat } from "@/features/records/recordFormat";
import { FreezeAuthorizationDialog } from "@/features/transactions/FreezeAuthorizationDialog";
import {
    myTransactionsDirectory,
    transactionsDirectory,
} from "@/features/transactions/transactionLabels";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import type { CardAuthorization } from "./cardsApi";

export function AuthorizationActivity({
    row,
    accountId,
    personal,
}: {
    row: CardAuthorization;
    accountId: string;
    personal: boolean;
}) {
    const { t, value } = useRecordFormat();
    const { can } = useAccountPermissions(accountId);
    const { pathname, search, state } = useLocation();
    const [freezing, setFreezing] = useState(false);
    const { approved, status, declineReason, transactionIds = [] } = row;
    const directory = personal
        ? myTransactionsDirectory(accountId)
        : transactionsDirectory(accountId);
    const pending = status === "PENDING";
    const awaitingCapture = pending && approved && transactionIds.length === 0;
    const Decision = approved ? Check : X;
    const Status = pending ? Clock3 : status === "REVERSED" ? Undo2 : CircleMinus;
    const statusText = awaitingCapture
        ? t("authorizations.awaitingCapture")
        : status === "REVERSED"
          ? t("authorizations.reversed")
          : status === "CLOSED"
            ? t("authorizations.closed")
            : value(status);

    return (
        <>
            <section className="space-y-5 py-6" aria-label={t("authorizations.activity")}>
                <h2 className="font-display text-lg font-bold tracking-tight">
                    {t("authorizations.activity")}
                </h2>
                <ol className="text-sm font-medium">
                    {approved != null && (
                        <li className="relative flex items-start gap-3 pb-5 before:absolute before:top-8 before:bottom-0 before:left-4 before:w-px before:bg-border">
                            <span
                                className={cn(
                                    "grid size-8 shrink-0 place-items-center rounded-full",
                                    approved
                                        ? "bg-brand-leaf/10 text-brand-leaf"
                                        : "bg-danger-bg text-danger",
                                )}
                            >
                                <Decision size={16} aria-hidden="true" />
                            </span>
                            <div className="min-w-0 pt-1.5 wrap-anywhere">
                                {t(
                                    approved
                                        ? "authorizations.approved"
                                        : "authorizations.declined",
                                )}
                                {!approved && declineReason && (
                                    <p className="mt-1 text-danger">
                                        <span className="sr-only">
                                            {t("transactions.declineReason")}{" "}
                                        </span>
                                        {value(declineReason).replaceAll("_", " ")}
                                    </p>
                                )}
                            </div>
                        </li>
                    )}
                    <li className="flex items-center gap-3">
                        <span
                            className={cn(
                                "grid size-8 shrink-0 place-items-center rounded-full bg-accent text-muted-foreground",
                                pending &&
                                    "bg-amber-500/10 text-amber-800 [[data-theme=dark]_&]:text-amber-300",
                            )}
                        >
                            <Status size={16} aria-hidden="true" />
                        </span>
                        {statusText}
                    </li>
                </ol>
                {(personal || can("account.wallets.view")) &&
                    transactionIds.map((id, index) => (
                        <Link
                            key={id}
                            className="flex items-center gap-2 text-sm font-semibold text-brand-leaf underline-offset-4 hover:underline"
                            to={`${directory}/${encodeURIComponent(id)}`}
                            state={{ authorizationReturn: { to: pathname + search, state } }}
                        >
                            {transactionIds.length === 1
                                ? t("authorizations.viewTransaction")
                                : t("authorizations.viewNumberedTransaction", {
                                      number: index + 1,
                                  })}
                            <ArrowRight size={16} aria-hidden="true" />
                        </Link>
                    ))}
            </section>
            {row.canFreezeCard && approved && pending && !row.cardDeleted && (
                <section className="space-y-4 pt-6">
                    <h2 className="font-display text-lg font-bold tracking-tight">
                        {t("authorizations.unrecognized")}
                    </h2>
                    <Button
                        className="w-full cursor-pointer bg-card"
                        variant="secondary"
                        onClick={() => setFreezing(true)}
                    >
                        <Snowflake size={17} aria-hidden="true" />
                        {t("disputes.freeze")}
                    </Button>
                    {freezing && (
                        <FreezeAuthorizationDialog
                            accountId={accountId}
                            authorization={{ ...row, cardLast4: row.cardId.last4 }}
                            onClose={() => setFreezing(false)}
                        />
                    )}
                </section>
            )}
        </>
    );
}
