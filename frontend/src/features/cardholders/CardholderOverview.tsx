import { ChevronRight, Leaf, Mail, MapPin, UserRound } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useAccountPermissions } from "@/features/accounts";
import { useI18n } from "@/shared/i18n/useI18n";
import { RecordCopyButton } from "@/features/records/RecordCopyButton";
import { cardholderName } from "./cardholderLabels";
import type { Cardholder } from "./cardholdersApi";
import { RecentCards } from "@/features/cards/RecentCards";
import { recentCardsQuery, useAccountCardsQuery } from "@/features/cards/cardsApi";

function BillingAddress({ cardholder }: { cardholder: Cardholder }) {
    const { t, locale } = useI18n();
    const code = cardholder.billingCountry;
    const country = /^[A-Za-z]{2}$/.test(code)
        ? new Intl.DisplayNames(locale, { type: "region" }).of(code)
        : code;
    const city = [cardholder.billingCity, cardholder.billingState].filter(Boolean).join(", ");
    const lines = [
        cardholder.billingAddressLine1,
        cardholder.billingAddressLine2,
        [city, cardholder.billingPostalCode].filter(Boolean).join(" "),
        country,
    ].filter(Boolean);

    return (
        <section className="relative isolate flex min-h-64 flex-col justify-between gap-6 overflow-hidden rounded-2xl bg-linear-to-br from-[#427655] via-[#1a4934] to-[#0b251d] px-6 pt-6 pb-4 text-white shadow-lg ring-1 ring-white/15 ring-inset @sm:px-7">
            <div className="flex items-start justify-between gap-3">
                <h2 className="flex items-center gap-2 font-display font-semibold">
                    <MapPin size={18} aria-hidden="true" className="shrink-0 text-[#c7ed9e]" />
                    {t("cardholders.billingAddress")}
                </h2>
                <div
                    aria-hidden="true"
                    className="relative grid h-14 w-12 shrink-0 rotate-6 place-items-center rounded-sm border-2 border-dashed border-[#d6efbf]/70 text-[#d6efbf]"
                >
                    <div className="grid h-11 w-9 place-items-center border border-current/50 bg-white/10">
                        <Leaf size={22} strokeWidth={1.5} />
                    </div>
                    <svg
                        className="absolute -bottom-3 -left-16 w-24 -rotate-12 text-[#c7ed9e]/50"
                        viewBox="0 0 96 34"
                        fill="none"
                        stroke="currentColor"
                    >
                        <path d="M1 7Q13 1 25 7T49 7T73 7T97 7 M1 14Q13 8 25 14T49 14T73 14T97 14 M1 21Q13 15 25 21T49 21T73 21T97 21 M1 28Q13 22 25 28T49 28T73 28T97 28" />
                    </svg>
                </div>
            </div>
            <div className="text-base leading-relaxed wrap-anywhere text-white/85">
                {lines.length
                    ? lines.map((line, i) => (
                          <p
                              key={i}
                              className="first:mb-1 first:font-display first:text-xl first:font-bold first:text-white"
                          >
                              {line}
                          </p>
                      ))
                    : "—"}
            </div>
            {lines.length > 0 && <RecordCopyButton kind="address" value={lines.join("\n")} />}
        </section>
    );
}

function ContactDetails({
    accountId,
    cardholder,
    canViewMember,
    showHeading,
}: {
    accountId: string;
    cardholder: Cardholder;
    canViewMember: boolean;
    showHeading: boolean;
}) {
    const { t } = useI18n();
    const { user, member } = cardholder;
    const memberName = member?.effectiveDisplayName || cardholderName(user);
    const iconClass =
        "grid size-10 shrink-0 place-items-center rounded-full bg-brand-leaf/10 text-brand-leaf";
    return (
        <section className="@container min-w-0">
            <h2
                className={
                    showHeading
                        ? "border-b pb-4 font-display text-xl font-bold tracking-tight"
                        : "sr-only"
                }
            >
                {t("cardholders.contact")}
            </h2>
            <div className="flex items-center gap-3 py-4">
                <span className={iconClass}>
                    <Mail size={20} aria-hidden="true" strokeWidth={1.7} />
                </span>
                <div className="min-w-0 flex-1 wrap-anywhere">
                    <p className="text-sm text-muted-foreground">{t("common.email")}</p>
                    <p className="font-semibold @max-xs:text-sm">{user.email}</p>
                </div>
                <RecordCopyButton kind="email" value={user.email} />
            </div>
            {member && (
                <div className="relative flex items-center gap-3 border-t py-4">
                    <span className={iconClass}>
                        <UserRound size={20} aria-hidden="true" strokeWidth={1.7} />
                    </span>
                    <div className="min-w-0 flex-1 wrap-anywhere">
                        <p className="text-sm text-muted-foreground">{t("cardholders.member")}</p>
                        <p className="font-semibold">
                            {canViewMember ? (
                                <Link
                                    to={`/app/accounts/${accountId}/members/${member.id}`}
                                    className="after:absolute after:inset-0 hover:text-brand-leaf focus-visible:outline-ring"
                                >
                                    {memberName}
                                </Link>
                            ) : (
                                memberName
                            )}
                        </p>
                    </div>
                    {canViewMember && (
                        <ChevronRight
                            className="mr-2 shrink-0 text-muted-foreground"
                            size={18}
                            aria-hidden="true"
                        />
                    )}
                </div>
            )}
        </section>
    );
}

function IssuedCards({
    accountId,
    cardholderId,
    walletId,
}: {
    accountId: string;
    cardholderId: string;
    walletId?: string;
}) {
    const { t } = useI18n();
    const { state, search } = useLocation();
    const result = useAccountCardsQuery(
        { accountId, params: { ...recentCardsQuery, cardholderId, walletId } },
        { refetchOnMountOrArgChange: true },
    );
    return (
        <RecentCards
            accountId={accountId}
            title={t("cardholders.recentCards")}
            empty={t("cardholders.noCards")}
            allCards={{
                pathname: "cards",
                search: walletId ? `?${new URLSearchParams({ walletId })}` : "",
            }}
            cardState={{ cardholderReturn: { fromOverview: true, search, state } }}
            canOpen
            result={result}
        />
    );
}

export function CardholderOverview({
    accountId,
    cardholder,
    walletId,
}: {
    accountId: string;
    cardholder: Cardholder;
    walletId?: string;
}) {
    const { can } = useAccountPermissions(accountId);
    const canViewCards = can("account.cards.manage");
    const contact = (
        <ContactDetails
            accountId={accountId}
            cardholder={cardholder}
            canViewMember={can("account.members.manage")}
            showHeading={!canViewCards}
        />
    );
    return (
        <div className="grid items-start gap-6 pt-2 @max-2xl:mx-auto @max-2xl:max-w-md @2xl:grid-cols-[minmax(0,0.82fr)_minmax(0,1fr)] @2xl:gap-8 @4xl:gap-16">
            <div className="min-w-0 space-y-5">
                <BillingAddress cardholder={cardholder} />
                {canViewCards && contact}
            </div>
            {canViewCards ? (
                <IssuedCards
                    accountId={accountId}
                    cardholderId={cardholder.id}
                    walletId={walletId}
                />
            ) : (
                contact
            )}
        </div>
    );
}
