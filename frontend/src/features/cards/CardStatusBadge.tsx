import { CircleCheck, CircleMinus, CirclePause } from "lucide-react";
import { PaymentBadge } from "@/features/records/PaymentReceipt";
import { useI18n } from "@/shared/i18n/useI18n";
import { cardStatusLabel } from "./cardLabels";
import type { CardStatus } from "./cardsApi";

const badges = {
    active: { icon: CircleCheck, tone: "success" },
    inactive: { icon: CirclePause, tone: "pending" },
    canceled: { icon: CircleMinus, tone: "neutral" },
} as const;

export function CardStatusBadge({ status }: { status: CardStatus }) {
    const { t } = useI18n();
    return <PaymentBadge {...badges[status]}>{cardStatusLabel(t, status)}</PaymentBadge>;
}
