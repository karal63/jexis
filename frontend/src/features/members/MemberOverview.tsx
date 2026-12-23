import { Leaf, Mail } from "lucide-react";
import { useLocation } from "react-router-dom";
import { accountName, useAccountPermissions } from "@/features/accounts";
import { recentCardsQuery } from "@/features/cards/cardsApi";
import { RecentCards } from "@/features/cards/RecentCards";
import { RecordCopyButton } from "@/features/records/RecordCopyButton";
import { useI18n } from "@/shared/i18n/useI18n";
import { MemberTwoFactorBadge } from "./MemberTwoFactorBadge";
import { useMemberCardsQuery, type Member } from "./membersApi";

function MemberProfile({ member }: { member: Member }) {
    const { t } = useI18n();
    const { firstName, lastName, publicId, email } = member.user;
    const name = [firstName, lastName].filter(Boolean).join(" ").trim();

    return (
        <section className="@container min-w-0 space-y-3">
            <div className="relative isolate flex min-h-56 flex-col justify-between gap-10 overflow-hidden rounded-2xl bg-linear-to-br from-[#427655] via-[#1a4934] to-[#0b251d] p-6 text-white shadow-lg ring-1 ring-white/15 ring-inset @sm:p-7">
                <svg
                    aria-hidden="true"
                    viewBox="0 0 240 240"
                    className="absolute -top-8 -right-12 -z-10 w-64 mask-linear-to-r mask-linear-from-transparent mask-linear-to-black text-[#c7ed9e]/30"
                    fill="none"
                    stroke="currentColor"
                >
                    {Array.from({ length: 16 }, (_, i) => (
                        <ellipse
                            key={i}
                            cx="140"
                            cy="106"
                            rx="60"
                            ry="116"
                            transform={`rotate(${i * 6} 140 106)`}
                        />
                    ))}
                </svg>
                <h2 className="flex items-center gap-2 font-display font-semibold wrap-anywhere">
                    <Leaf size={21} className="shrink-0 text-[#c7ed9e]" aria-hidden="true" />
                    {accountName(member.account) || t("cardholders.member")}
                </h2>
                <div className="space-y-4 wrap-anywhere">
                    <p className="font-display text-2xl font-bold tracking-tight">
                        {name || member.effectiveDisplayName || email}
                    </p>
                    {publicId && (
                        <div>
                            <p className="text-sm text-white/75">{t("team.publicId")}</p>
                            <div className="flex items-center gap-1">
                                <code className="text-sm select-all">{publicId}</code>
                                <RecordCopyButton kind="publicId" value={publicId} />
                            </div>
                        </div>
                    )}
                </div>
            </div>
            <div className="flex items-center gap-3 py-4">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-leaf/10 text-brand-leaf">
                    <Mail size={20} aria-hidden="true" strokeWidth={1.7} />
                </span>
                <div className="min-w-0 flex-1 wrap-anywhere">
                    <p className="text-sm text-muted-foreground">{t("common.email")}</p>
                    <a
                        href={`mailto:${email}`}
                        className="font-semibold hover:text-brand-leaf focus-visible:outline-ring @max-xs:text-sm"
                    >
                        {email}
                    </a>
                </div>
                <RecordCopyButton kind="email" value={email} />
            </div>
            {member.twoFactorEnabled != null && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
                    <span className="text-sm text-muted-foreground">{t("mfa.title")}</span>
                    <MemberTwoFactorBadge enabled={member.twoFactorEnabled} />
                </div>
            )}
        </section>
    );
}

export function MemberOverview({ member }: { member: Member }) {
    const { t } = useI18n();
    const { pathname, search, state } = useLocation();
    const accountId = member.account.id;
    const { can } = useAccountPermissions(accountId);
    const result = useMemberCardsQuery(
        { accountId, memberId: member.id, params: recentCardsQuery },
        { refetchOnMountOrArgChange: true },
    );

    return (
        <div className="grid items-start gap-6 pt-2 @max-2xl:mx-auto @max-2xl:max-w-md @2xl:grid-cols-[minmax(0,0.82fr)_minmax(0,1fr)] @2xl:gap-8 @4xl:gap-16">
            <MemberProfile member={member} />
            <RecentCards
                accountId={accountId}
                title={t("team.assignedCards")}
                empty={t("team.empty.cards")}
                allCards="cards"
                cardState={{ memberReturn: { to: pathname + search, state } }}
                canOpen={can("account.cards.manage")}
                result={result}
            />
        </div>
    );
}
