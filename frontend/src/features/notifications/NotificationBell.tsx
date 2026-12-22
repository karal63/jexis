import * as Dialog from "@radix-ui/react-dialog";
import {
    Bell,
    Building2,
    CreditCard,
    Landmark,
    Mail,
    ReceiptText,
    Users,
    Wallet,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useState } from "react";
import { ChangeSummary } from "@/features/audit/AuditDetails";
import { useAuditFormat } from "@/features/audit/auditFormat";
import { useRecordFormat } from "@/features/records/recordFormat";
import { useI18n } from "@/shared/i18n/useI18n";
import { MarkAllRead } from "./InboxControls";
import { useNotificationDetails } from "./useNotificationDetails";
import {
    inboxPolling,
    useNotificationCountQuery,
    useNotificationsQuery,
    type InboxItem,
    type InboxScope,
} from "./notificationsApi";

const icons = {
    ACCOUNT: Building2,
    MEMBER: Users,
    INVITATION: Mail,
    CARDHOLDER: Users,
    CARD: CreditCard,
    WALLET: Wallet,
    BANK_ACCOUNT: Landmark,
    SUBSCRIPTION: ReceiptText,
    TRANSFER: Landmark,
    DISPUTE: ReceiptText,
};

function Preview({ item, onOpen }: { item: InboxItem; onOpen: () => void }) {
    const { event, readAt } = item;
    const { date } = useRecordFormat();
    const { t, transferAmount, direction } = useAuditFormat(event);
    const Icon = icons[event.resourceType];
    return (
        <button
            type="button"
            onClick={onOpen}
            className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-muted/70 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        >
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-brand-leaf">
                <Icon size={17} aria-hidden="true" />
            </span>
            <span className="grid min-w-0 flex-1 gap-1 text-xs wrap-anywhere">
                <span className="text-sm font-semibold">{t(`audit.action.${event.action}`)}</span>
                <span>
                    {event.actorName} ·{" "}
                    {event.resourceType === "ACCOUNT"
                        ? t("audit.resource.ACCOUNT")
                        : event.resourceName}
                </span>
                {transferAmount ? (
                    <span>
                        {direction && direction + " · "}
                        {transferAmount}
                    </span>
                ) : (
                    <ChangeSummary entry={event} />
                )}
                <time dateTime={event.createdAt} className="text-muted-foreground">
                    {date(event.createdAt)}
                </time>
            </span>
            {!readAt && (
                <span className="mt-1.5 size-2 shrink-0 rounded-full bg-brand-green">
                    <span className="sr-only">{t("inbox.unread")}</span>
                </span>
            )}
        </button>
    );
}

export function NotificationBell(scope: InboxScope) {
    const { accountId } = scope;
    const { t } = useI18n();
    const [open, setOpen] = useState(false);
    const { show, details } = useNotificationDetails(accountId);
    const countResult = useNotificationCountQuery(scope, inboxPolling);
    const count = countResult.isError ? undefined : countResult.currentData?.count;
    const result = useNotificationsQuery(
        { ...scope, params: { page: 1, pageSize: 5 } },
        { ...inboxPolling, skip: !open },
    );
    const items = result.currentData?.items;
    return (
        <>
            <Dialog.Root open={open} onOpenChange={setOpen} modal={false}>
                <Dialog.Trigger
                    aria-label={count ? t("inbox.badge", { count }) : t("inbox.title")}
                    className="relative grid size-9 place-items-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-ring data-[state=open]:bg-accent"
                >
                    <Bell size={19} aria-hidden="true" />
                    {!!count && (
                        <span
                            aria-hidden="true"
                            className="absolute -top-0.5 -right-0.5 min-w-4 rounded-full bg-brand-green px-1 text-center text-[10px] leading-4 font-bold text-primary-foreground"
                        >
                            {count > 99 ? "99+" : count}
                        </span>
                    )}
                </Dialog.Trigger>
                <Dialog.Content
                    aria-describedby={undefined}
                    className="absolute top-full right-0 z-50 mt-2 flex max-h-[calc(100dvh-6rem)] w-96 max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-xl motion-safe:animate-in motion-safe:slide-in-from-top-2"
                >
                    <div className="flex flex-wrap items-center justify-between gap-1 border-b px-4 py-2">
                        <Dialog.Title className="font-display font-bold">
                            {t("inbox.title")}
                        </Dialog.Title>
                        <MarkAllRead
                            accountId={accountId}
                            disabled={!count && !items?.some((item) => !item.readAt)}
                        />
                    </div>
                    <div className="divide-y overflow-y-auto overscroll-contain">
                        {result.isError ? (
                            <div role="alert" className="p-6 text-center text-sm">
                                {t("inbox.error")}{" "}
                                <button
                                    className="font-semibold text-brand-leaf underline"
                                    onClick={() => void result.refetch()}
                                >
                                    {t("accounts.retry")}
                                </button>
                            </div>
                        ) : items?.length ? (
                            items.map((item) => (
                                <Preview
                                    key={item.id}
                                    item={item}
                                    onOpen={() => {
                                        setOpen(false);
                                        void show(item);
                                    }}
                                />
                            ))
                        ) : (
                            <p
                                role="status"
                                className="p-8 text-center text-sm text-muted-foreground"
                            >
                                {t(items ? "inbox.empty" : "route.loading")}
                            </p>
                        )}
                    </div>
                    <Dialog.Close asChild>
                        <Link
                            to={`/app/accounts/${accountId}/notifications`}
                            className="shrink-0 border-t p-3 text-center text-sm font-semibold text-brand-leaf hover:bg-accent focus-visible:outline-ring"
                        >
                            {t("inbox.all")}
                        </Link>
                    </Dialog.Close>
                </Dialog.Content>
            </Dialog.Root>
            {details}
        </>
    );
}
