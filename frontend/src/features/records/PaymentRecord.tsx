import { ArrowLeftRight, ChevronRight, Landmark, Wallet } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useAccountPermissions } from "@/features/accounts";
import { cardsDirectory } from "@/features/cards/cardLabels";
import { useRecordFormat } from "./recordFormat";

function PaymentDetail({
    icon,
    label,
    children,
    to,
}: {
    icon: ReactNode;
    label: string;
    children: ReactNode;
    to?: string;
}) {
    const content = (
        <>
            <span
                className="grid w-12 shrink-0 place-items-center text-brand-leaf"
                aria-hidden="true"
            >
                {icon}
            </span>
            <div className="min-w-0 flex-1 wrap-anywhere">
                <p className="text-sm text-muted-foreground">{label}</p>
                <p className="mt-0.5 font-semibold">{children}</p>
            </div>
            {to && (
                <ChevronRight
                    className="shrink-0 text-muted-foreground"
                    aria-hidden="true"
                    size={18}
                />
            )}
        </>
    );

    return to ? (
        <Link
            to={to}
            className="flex items-center gap-4 rounded-lg py-3 transition-colors hover:bg-accent focus-visible:outline-ring"
        >
            {content}
        </Link>
    ) : (
        <div className="flex items-center gap-4 py-3">{content}</div>
    );
}

type Payment = {
    wallet: { id: string; name: string; deleted: boolean };
    card: { id: string; last4: string; deleted: boolean } | null;
    bankName?: string | null;
    bankAccountLast4?: string | null;
    merchantName?: string | null;
    paymentMethod?: string | null;
};

function PaymentDetails({ accountId, row }: { accountId: string; row: Payment }) {
    const { t, value } = useRecordFormat();
    const { can } = useAccountPermissions(accountId);
    const { wallet, card, bankName, bankAccountLast4, paymentMethod } = row;

    return (
        <section className="pb-5 last:pb-0">
            <h2 className="mb-2 font-display text-lg font-bold tracking-tight">
                {t("transactions.paymentDetails")}
            </h2>

            <PaymentDetail
                icon={<Wallet size={28} strokeWidth={1.6} />}
                label={t("team.wallet")}
                to={
                    wallet.id && !wallet.deleted && can("account.wallets.view")
                        ? `/app/accounts/${accountId}/wallets/${wallet.id}`
                        : undefined
                }
            >
                {wallet.name}
            </PaymentDetail>
            {card && (
                <PaymentDetail
                    icon={
                        <span className="relative h-8 w-12 overflow-hidden rounded-md bg-linear-to-br from-[#477b58] to-[#142c20] shadow-sm">
                            <span className="absolute -top-3 -right-6 size-14 rounded-full border border-white/25 ring-4 ring-white/10" />
                            <span className="absolute top-2 left-2 h-1.5 w-2 rounded-[2px] bg-[#ebd8a4]" />
                        </span>
                    }
                    label={t("team.value.card")}
                    to={
                        !card.deleted && can("account.cards.manage")
                            ? `${cardsDirectory(accountId)}/${card.id}`
                            : undefined
                    }
                >
                    •••• {card.last4}
                </PaymentDetail>
            )}
            {(bankName || bankAccountLast4) && (
                <PaymentDetail
                    icon={<Landmark size={26} strokeWidth={1.6} />}
                    label={bankAccountLast4 ? t("transactions.bankAccount") : t("team.bank")}
                >
                    {bankName && (row.merchantName?.trim() || !bankAccountLast4) && (
                        <span>{bankName} </span>
                    )}
                    {bankAccountLast4 && (
                        <span className="whitespace-nowrap">•••• {bankAccountLast4}</span>
                    )}
                </PaymentDetail>
            )}
            {paymentMethod && !(card && paymentMethod === "CARD") && (
                <PaymentDetail
                    icon={<ArrowLeftRight size={24} />}
                    label={t("transactions.paymentMethod")}
                >
                    {value(paymentMethod)}
                </PaymentDetail>
            )}
        </section>
    );
}

export function PaymentRecord({
    accountId,
    payment,
    receipt,
    children,
}: {
    accountId: string;
    payment: Payment;
    receipt: ReactNode;
    children: ReactNode;
}) {
    return (
        <div className="grid items-start gap-8 @2xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] @5xl:gap-16">
            {receipt}
            <div className="min-w-0 divide-y @2xl:pt-3">
                <PaymentDetails accountId={accountId} row={payment} />
                {children}
            </div>
        </div>
    );
}
