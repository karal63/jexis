import { Link } from "react-router-dom";
import { useRecordFormat } from "@/features/records/recordFormat";
import { RecordFields } from "@/shared/ui/record-fields";
import type { TranslationKey } from "@/shared/i18n/en";
import { useAdminAccess, useAdminRead } from "../access";
import { AdminActions } from "../AdminActions";
import { ReadState, UserLink } from "../company";
import { companyName, linkStyle } from "../companyInfo";
import { FinancialActivity } from "./Activity";
import { CompanyReference, SourceLink } from "./Links";
import { Status } from "./Directory";
import {
    catalog,
    localTime,
    related,
    timelineScope,
    type Directory,
    type FinanceRow,
    type Scope,
} from "./catalog";

function RelatedLists({
    section,
    row,
    accountId,
}: {
    section: Directory;
    row: FinanceRow;
    accountId: string;
}) {
    const { can } = useAdminAccess();
    const { t } = useRecordFormat();
    const lists: [Directory, string][] = [];
    switch (section) {
        case "wallets":
            lists.push(
                ["cards", "walletId"],
                ["transactions", "walletId"],
                ["authorizations", "walletId"],
                ["transfers", "walletId"],
                ["disputes", "walletId"],
            );
            break;
        case "card-holders":
            lists.push(["cards", "cardHolderId"]);
            break;
        case "cards":
            lists.push(["transactions", "cardId"], ["authorizations", "cardId"]);
            break;
        case "authorizations":
            lists.push(["transactions", "authorizationId"]);
            break;
        case "external-accounts":
            lists.push(["transfers", "externalAccountId"]);
            break;
        case "transactions":
            if (row.type?.endsWith("_TRANSFER")) lists.push(["transfers", "transactionId"]);
            else if (row.type === "CARD_TRANSACTION") lists.push(["disputes", "transactionId"]);
            break;
    }
    const visible = lists.filter(([key]) => can(catalog[key].permission));
    if (!visible.length) return null;
    return (
        <nav className="flex flex-wrap gap-2" aria-label={t("cards.relatedRecords")}>
            {visible.map(([key, param]) => (
                <Link
                    key={key}
                    className={
                        linkStyle + " rounded-lg border border-border bg-card px-3 py-2 text-sm"
                    }
                    to={"/admin/" + key + "?" + new URLSearchParams({ accountId, [param]: row.id })}
                >
                    {t(catalog[key].label)}
                </Link>
            ))}
        </nav>
    );
}

export function FinanceDetails({
    section,
    id,
    scope,
}: {
    section: Directory;
    id: string;
    scope: Scope;
}) {
    const { t, date, value, amount } = useRecordFormat();
    const { can } = useAdminAccess();
    const params = new URLSearchParams({ ...scope, recordId: id });
    const result = useAdminRead<{ items: FinanceRow[] }>("/admin/" + section + "?" + params);
    if (!result.currentData) return <ReadState {...result} />;
    const row = result.currentData.items.find((item) => item.id === id);
    if (!row) return <p role="status">{t("admin.nothingFound")}</p>;
    const { wallet, company, accountId, merchant, card, authorizationId } = related(row);
    if (!accountId) return <p role="alert">{t("admin.nothingFound")}</p>;
    const walletId = wallet?.id ?? row.walletId;
    const transactionId = row.transaction?.id ?? row.transactionId;
    const reference =
        row.stripeFinancialAccountId ??
        row.stripeCardHolderId ??
        row.stripeExternalAccountId ??
        row.stripeCardId ??
        row.stripeAuthorizationId ??
        row.stripeObjectId ??
        row.stripeDisputeId ??
        row.stripeTransferId;
    const digits = row.last4 ?? row.bankAccountLast4;
    const money = (units?: number, currency?: string) =>
        units != null && currency
            ? amount({ amount: units, currency }, { currencyDisplay: "code" })
            : null;
    const timestamp = (time?: string) => (time ? date(localTime(time)) : null);
    const pending = row.status === "UNCONFIRMED" || row.status === "AWAITING_EVENT";
    return (
        <>
            <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-xl font-semibold wrap-anywhere">
                    {row.name || merchant || row.bankName || row.brand || value(row.type)}
                </h2>
                <Status row={row} />
                {digits && <span className="font-mono text-sm">•• {digits}</span>}
            </div>
            {(pending || row.mismatch) && (
                <div className="space-y-2 rounded-lg border border-border bg-card p-4 text-sm">
                    <p className="font-medium">
                        {t(
                            row.mismatch
                                ? "finance.step.AMOUNT_MISMATCH"
                                : row.reconcile
                                  ? "finance.step.RECONCILE_TRANSFER"
                                  : "finance.step.CHECK_TRANSFER",
                        )}
                    </p>
                    {row.reconcile && can("admin.reconciliation.read") && (
                        <Link
                            to={"/admin/reconciliation?accountId=" + accountId}
                            className={linkStyle}
                        >
                            {t("finance.reconciliation")}
                        </Link>
                    )}
                </div>
            )}
            <RecordFields
                fields={{
                    [t("team.recordId")]: row.id,
                    [t("audit.resource.ACCOUNT")]: (
                        <CompanyReference id={accountId} name={company && companyName(company)} />
                    ),
                    [t("admin.companyId")]: company ? accountId : null,
                    [t("team.wallet")]: walletId && (
                        <SourceLink source="wallets" id={walletId} accountId={accountId}>
                            {wallet?.name ?? row.walletName}
                        </SourceLink>
                    ),
                    [t("team.cardholder")]: row.cardHolder && (
                        <SourceLink
                            source="card-holders"
                            id={row.cardHolder.id}
                            accountId={accountId}
                        >
                            {row.cardHolder.name}
                        </SourceLink>
                    ),
                    [t("audit.user")]: row.user && (
                        <UserLink
                            id={row.user.id}
                            name={row.user.firstName + " " + row.user.lastName}
                        />
                    ),
                    [t("audit.resource.CARD")]: card && (
                        <SourceLink source="cards" id={card.id} accountId={accountId}>
                            {card.brand} •• {card.last4}
                        </SourceLink>
                    ),
                    [t("authorizations.id")]: authorizationId && (
                        <SourceLink
                            source="authorizations"
                            id={authorizationId}
                            accountId={accountId}
                        />
                    ),
                    [t("transactions.id")]: transactionId && (
                        <SourceLink
                            source="transactions"
                            id={transactionId}
                            accountId={accountId}
                        />
                    ),
                    [t("audit.bankAccountId")]: row.externalAccountId && (
                        <SourceLink
                            source="external-accounts"
                            id={row.externalAccountId}
                            accountId={accountId}
                        />
                    ),
                    [t("admin.status")]: row.status && value(row.status),
                    [t("team.approval")]: row.approved != null ? value(String(row.approved)) : null,
                    [t("transactions.declineReason")]:
                        row.declineReason && value(row.declineReason),
                    [t("team.type")]: row.type && value(row.type),
                    [t("team.direction")]: row.direction && value(row.direction),
                    [t("team.currency")]: row.currency?.toUpperCase(),
                    [t("wallets.balance")]: money(row.availableBalance, row.currency),
                    [t("team.amount")]: money(row.amount, row.currency),
                    [t("authorizations.requested")]: money(
                        row.requestedAmount,
                        row.requestedCurrency,
                    ),
                    [t("transactions.merchantAmount")]: money(
                        row.merchantAmount,
                        row.merchantCurrency,
                    ),
                    [t("team.merchant")]: merchant,
                    [t("team.category")]: row.merchantCategory,
                    [t("admin.location")]: [row.merchantCity, row.merchantCountry ?? row.country]
                        .filter(Boolean)
                        .join(", "),
                    [t("team.bank")]: row.bankName,
                    [t("transactions.paymentMethod")]:
                        row.paymentMethod && value(row.paymentMethod),
                    [t("cards.limits")]: row.spendingLimits?.length
                        ? row.spendingLimits.map((limit) => (
                              <div key={limit.interval}>
                                  {t(("cards.interval." + limit.interval) as TranslationKey)} ·{" "}
                                  {money(limit.amount, row.currency ?? "USD")}
                              </div>
                          ))
                        : null,
                    [t("cards.expiryYear")]: row.expYear,
                    [t("team.reason")]: row.replacementReason
                        ? t(("cards.reason." + row.replacementReason) as TranslationKey)
                        : row.reason && value(row.reason),
                    [t("audit.replacementId")]: row.replacementCardId && (
                        <SourceLink
                            source="cards"
                            id={row.replacementCardId}
                            accountId={accountId}
                        />
                    ),
                    [t("audit.fundsStatus")]: row.fundsStatus && value(row.fundsStatus),
                    [t("finance.stripeReference")]: reference,
                    [t("finance.stripeTransaction")]: row.stripeTransactionId,
                    [t("audit.requestId")]: row.commandId,
                    "Stripe Connect": row.stripeAccountId,
                    "Stripe Financial Account": row.financialAccountId,
                    [t("finance.destination")]: row.destinationId,
                    [t("admin.created")]: timestamp(row.createdAt),
                    [t("finance.stripeTime")]: timestamp(row.stripeCreatedAt),
                    [t("admin.updated")]: timestamp(row.updatedAt),
                    [t("team.resolvedAt")]: timestamp(row.resolvedAt),
                    [t("admin.deletedAt")]: timestamp(row.deletedAt),
                    [t("transactions.expectedArrival")]: timestamp(row.expectedArrivalDate),
                    [t("finance.cutoff")]: pending ? timestamp(row.cutoffAt) : null,
                }}
            />
            {section === "cards" && (
                <AdminActions
                    key={row.id}
                    id={row.id}
                    target={[
                        row.brand,
                        digits && "•• " + digits,
                        company && companyName(company),
                        accountId,
                    ]
                        .filter(Boolean)
                        .join(" · ")}
                    endpoint={"/admin/accounts/" + accountId + "/cards/" + row.id}
                    actions={
                        row.status === "active" && !row.isDeleted && !row.replacementPending
                            ? ["admin.cards.freeze"]
                            : []
                    }
                    refresh={result.refetch}
                />
            )}
            <RelatedLists section={section} row={row} accountId={accountId} />
            {can("admin.financial-activity.read") && (
                <FinancialActivity
                    key={id}
                    embedded
                    scope={{ accountId, ...timelineScope(section, row) }}
                />
            )}
        </>
    );
}
