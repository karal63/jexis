import {
    ArrowLeft,
    CircleCheck,
    CircleMinus,
    CircleX,
    Clock3,
    CreditCard,
    Store,
    Undo2,
} from "lucide-react";
import { Link, useLocation, useParams } from "react-router-dom";
import { useAppSelector } from "@/app/hooks";
import { AuthorizationActivity } from "@/features/cards/AuthorizationActivity";
import { PaymentRecord } from "@/features/records/PaymentRecord";
import { PaymentBadge, PaymentReceipt } from "@/features/records/PaymentReceipt";
import { useCardAuthorizationQuery, type CardAuthorization } from "@/features/cards/cardsApi";
import { useRecordFormat } from "@/features/records/recordFormat";
import { useMemberReturn } from "@/features/members/useMemberReturn";
import { getApiError } from "@/shared/api/apiError";
import { useI18n } from "@/shared/i18n/useI18n";
import { Button } from "@/shared/ui/button";

function AuthorizationReceipt({ row }: { row: CardAuthorization }) {
    const { t, amount, value } = useRecordFormat();
    const merchant = row.merchantName?.trim();
    const title = t("team.value.card_authorization");
    const { approved, status } = row;
    const reversed = status === "REVERSED";
    const showStatus = approved == null || reversed;

    return (
        <PaymentReceipt
            kind="authorizations"
            row={row}
            summary={
                <div className="flex items-center gap-2 text-sm font-medium">
                    <CreditCard className="shrink-0" size={16} aria-hidden="true" />
                    {merchant ? <h1>{title}</h1> : t("team.value.card")}
                </div>
            }
            badge={
                showStatus ? (
                    <PaymentBadge
                        icon={reversed ? Undo2 : status === "PENDING" ? Clock3 : CircleMinus}
                        tone={status === "PENDING" ? "pending" : "neutral"}
                    >
                        {value(status)}
                    </PaymentBadge>
                ) : (
                    <PaymentBadge
                        icon={approved ? CircleCheck : CircleX}
                        tone={approved ? "success" : "danger"}
                    >
                        {value(String(approved))}
                    </PaymentBadge>
                )
            }
            icon={merchant ? Store : CreditCard}
            heading={merchant ? <h2>{merchant}</h2> : <h1>{title}</h1>}
            total={amount(row, { signDisplay: "never" })}
        >
            <p className="mt-2 text-sm text-muted-foreground">{t("authorizations.requested")}</p>
        </PaymentReceipt>
    );
}

export default function CardAuthorizationPage({ personal = false }: { personal?: boolean }) {
    const memberReturn = useMemberReturn();
    const { accountId = "", cardId, authorizationId = "" } = useParams();
    const userId = useAppSelector((state) => state.session.user?.id);
    const { t } = useI18n();
    const { state } = useLocation();
    const cardReturn = cardId ? state?.cardReturn : undefined;
    const {
        currentData: row,
        error,
        refetch,
    } = useCardAuthorizationQuery(authorizationId, {
        refetchOnMountOrArgChange: true,
        refetchOnFocus: true,
    });
    const apiError = error && getApiError(error, t);
    // The single-record endpoint is global. Check the scope of the current route.
    const mismatch =
        row &&
        (row.walletId.account.id !== accountId ||
            (cardId && row.cardId.id !== cardId) ||
            (personal && row.cardId.user.id !== userId));

    return (
        <section className="@container mx-auto max-w-5xl space-y-6">
            <Link
                relative="path"
                to={
                    memberReturn?.to ?? {
                        pathname: "..",
                        search: cardReturn?.search ?? state?.directorySearch,
                    }
                }
                state={memberReturn?.state ?? cardReturn?.state}
                className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
            >
                <ArrowLeft size={16} aria-hidden="true" />
                {memberReturn?.label ??
                    t(cardId ? "cards.backToCard" : "transactions.backToAuthorizations")}
            </Link>
            {mismatch || apiError?.status === 404 ? (
                <p role="alert" className="text-sm text-danger">
                    {t("api.AUTHORIZATION_NOT_FOUND")}
                </p>
            ) : apiError ? (
                <div className="flex flex-wrap items-center gap-3">
                    <p role="alert" className="text-sm text-danger">
                        {apiError.message}
                    </p>
                    <Button variant="secondary" size="small" onClick={() => void refetch()}>
                        {t("accounts.retry")}
                    </Button>
                </div>
            ) : row ? (
                <PaymentRecord
                    key={row.id}
                    accountId={accountId}
                    payment={{
                        wallet: {
                            id: row.walletId.id,
                            name: row.walletId.name,
                            deleted: row.walletDeleted,
                        },
                        card: {
                            id: row.cardId.id,
                            last4: row.cardId.last4,
                            deleted: row.cardDeleted,
                        },
                    }}
                    receipt={<AuthorizationReceipt row={row} />}
                >
                    <AuthorizationActivity accountId={accountId} row={row} personal={personal} />
                </PaymentRecord>
            ) : (
                <p role="status" className="text-sm text-muted-foreground">
                    {t("route.loading")}
                </p>
            )}
        </section>
    );
}
