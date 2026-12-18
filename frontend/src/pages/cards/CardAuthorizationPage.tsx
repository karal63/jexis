import { ArrowLeft } from "lucide-react";
import { Link, useLocation, useParams } from "react-router-dom";
import { useAppSelector } from "@/app/hooks";
import { useCardAuthorizationQuery, type CardAuthorization } from "@/features/cards/cardsApi";
import { useRecordFormat } from "@/features/records/recordFormat";
import { useMemberReturn } from "@/features/members/useMemberReturn";
import { getApiError } from "@/shared/api/apiError";
import { useI18n } from "@/shared/i18n/useI18n";
import { Button } from "@/shared/ui/button";
import { RecordFields } from "@/shared/ui/record-fields";
import { RecordHeader } from "@/shared/ui/record-header";

function AuthorizationDetails({ row }: { row: CardAuthorization }) {
    const { t, amount, date, value } = useRecordFormat();
    return (
        <>
            <RecordHeader title={t("team.value.card_authorization")} actions={[]} />
            <RecordFields
                fields={{
                    [t("team.merchant")]: row.merchantName,
                    [t("team.amount")]: amount(row),
                    [t("team.status")]: value(row.status),
                    [t("team.approval")]: row.approved == null ? null : value(String(row.approved)),
                    [t("team.createdAt")]: date(row.createdAt),
                    [t("team.last4")]: `•••• ${row.cardId.last4}`,
                    [t("team.wallet")]: row.walletId.name,
                    [t("team.category")]: row.merchantCategory,
                    [t("team.city")]: row.merchantCity,
                    [t("team.country")]: row.merchantCountry,
                    [t("cards.reference")]: <span className="font-mono">{row.id}</span>,
                }}
            />
        </>
    );
}

export default function CardAuthorizationPage({ personal = false }: { personal?: boolean }) {
    const memberReturn = useMemberReturn();
    const { accountId, cardId, authorizationId = "" } = useParams();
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
        <section className="space-y-5">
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
                <AuthorizationDetails row={row} />
            ) : (
                <p role="status" className="text-sm text-muted-foreground">
                    {t("route.loading")}
                </p>
            )}
        </section>
    );
}
