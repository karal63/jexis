import { SupportLink } from "@/features/support/SupportLink";
import { PermissionGate } from "@/features/accounts/ui/AccountPermissionGuard";
import * as Dialog from "@radix-ui/react-dialog";
import {
    ArrowLeft,
    ArrowLeftRight,
    Bell,
    Check,
    ChevronLeft,
    ContactRound,
    CreditCard,
    Headset,
    History,
    IdCard,
    Landmark,
    LayoutDashboard,
    LogOut,
    ReceiptText,
    Settings,
    SunMoon,
    Users,
    WalletCards,
} from "lucide-react";
import { Suspense, useEffect, useRef, useState } from "react";
import { Link, Outlet, useMatch, useParams } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "@/app/hooks";
import {
    accountName,
    useAccountOnboardingQuery,
    useAccountPermissions,
    useAccountQuery,
} from "@/features/accounts";
import { setLastVisitedAccount } from "@/features/accounts/model/lastVisitedAccount";
import { NotificationBell } from "@/features/notifications/NotificationBell";
import { useLogoutMutation } from "@/features/auth";
import { myCardsDirectory } from "@/features/cards/cardLabels";
import { roleLabel } from "@/features/members/memberRoles";
import { useAccountSubscriptionPlanQuery } from "@/features/subscriptions/subscriptionsApi";
import { setTheme, type Theme } from "@/features/theme/store/themeSlice";
import {
    myTransactionsDirectory,
    transactionsDirectory,
} from "@/features/transactions/transactionLabels";
import { getApiError } from "@/shared/api/apiError";
import { useI18n } from "@/shared/i18n/useI18n";
import { AccountSwitcher } from "@/shared/ui/account-switcher";
import { ProfileMenuCard } from "@/features/profile/ui/ProfileMenuCard";
import { profileMenuStyles, useProfileIdentity } from "@/features/profile/ui/profileMenu";
import { cn } from "@/shared/lib/utils";
import { type WorkspaceLink, WorkspaceShell, WorkspaceSidebar } from "@/shared/ui/workspace-shell";

export default function AccountWorkspaceLayout() {
    const { accountId = "" } = useParams();
    const { t } = useI18n();
    const dispatch = useAppDispatch();
    const { user, initials } = useProfileIdentity();
    const theme = useAppSelector((state) => state.theme.theme);
    const [themeOpen, setThemeOpen] = useState(false);
    const themeCloseTimer = useRef<number | null>(null);
    const [logout, { isLoading: signingOut }] = useLogoutMutation();
    const [logoutError, setLogoutError] = useState<unknown>(null);
    const { currentData: account } = useAccountQuery(accountId, { skip: !accountId });
    const { currentData: onboarding } = useAccountOnboardingQuery(accountId, {
        skip: !accountId,
    });
    const name = account && (accountName(account) || t("accounts.untitled"));
    const accountPath = `/app/accounts/${accountId}`;
    const { can, ready: permissionsReady } = useAccountPermissions(accountId);
    const canManageMembers = can("account.members.manage");
    const canManageCards = can("account.cards.manage");
    const cardsPath = `${accountPath}/cards`;
    const cardsOpen = useMatch(`${cardsPath}/*`);
    const myCardsPath = myCardsDirectory(accountId);
    const myCardsOpen = useMatch(myCardsPath);
    const canViewWallets = can("account.wallets.view");
    const transactionsPath = transactionsDirectory(accountId);
    const transactionsOpen = useMatch(`${transactionsPath}/*`);
    const myTransactionsPath = myTransactionsDirectory(accountId);
    const myTransactionsOpen = useMatch(`${myTransactionsPath}/*`);
    const canManageCardholders = can("account.cardholders.manage");
    const cardholdersPath = `${accountPath}/cardholders`;
    const cardholdersOpen = useMatch(`${cardholdersPath}/*`);
    const walletsPath = `${accountPath}/wallets`;
    const walletsOpen = useMatch(`${walletsPath}/*`);
    const subscriptionPath = `${accountPath}/subscription`;
    const subscriptionOpen = useMatch(`${subscriptionPath}/*`);
    const canManageSubscription = can("account.subscription.manage");
    const canManageSettings = can("account.settings.manage");
    const bankAccountsPath = `${accountPath}/bank-accounts`;
    const bankAccountsOpen = useMatch(bankAccountsPath);
    const inboxPath = `${accountPath}/notifications`;
    const inboxOpen = useMatch(inboxPath);
    const auditPath = `${accountPath}/audit-logs`;
    const auditOpen = useMatch(auditPath);
    const teamOpen = useMatch(`${accountPath}/members/*`);
    const settingsOpen = useMatch(`${accountPath}/settings`);
    const showWorkspace =
        onboarding?.status === "COMPLETED" ||
        teamOpen ||
        auditOpen ||
        inboxOpen ||
        cardsOpen ||
        myCardsOpen ||
        myTransactionsOpen ||
        transactionsOpen ||
        walletsOpen ||
        cardholdersOpen ||
        (bankAccountsOpen && canManageSettings) ||
        subscriptionOpen;
    const subscriptionQuery = useAccountSubscriptionPlanQuery(accountId, {
        skip: !accountId || !showWorkspace || !canManageSubscription,
        refetchOnMountOrArgChange: true,
    });
    const subscription =
        canManageSubscription && !subscriptionQuery.isError
            ? subscriptionQuery.currentData
            : undefined;
    const planName =
        subscription?.currentPlanName ??
        (subscription?.status === "INCOMPLETE" ? undefined : subscription?.name);
    const accountRole = !permissionsReady
        ? undefined
        : can("account.delete")
          ? "OWNER"
          : canManageMembers
            ? "ADMIN"
            : "MEMBER";
    useEffect(() => {
        if (user?.id && account) setLastVisitedAccount(user.id, account.id);
    }, [user?.id, account]);

    function cancelThemeClose() {
        if (themeCloseTimer.current !== null) window.clearTimeout(themeCloseTimer.current);
        themeCloseTimer.current = null;
    }

    function closeThemeSoon() {
        cancelThemeClose();
        themeCloseTimer.current = window.setTimeout(() => setThemeOpen(false), 120);
    }

    async function signOut() {
        setLogoutError(null);
        try {
            await logout().unwrap();
        } catch (error) {
            setLogoutError(error);
        }
    }

    useEffect(
        () => () => {
            if (themeCloseTimer.current !== null) window.clearTimeout(themeCloseTimer.current);
        },
        [],
    );

    if (!showWorkspace) return <Outlet />;

    const managementLinks: WorkspaceLink[] = [];
    if (canManageMembers) {
        managementLinks.push({
            to: `${accountPath}/members`,
            label: t("accounts.navTeam"),
            icon: Users,
            matchChildren: true,
        });
    }
    if (can("account.audit.view")) {
        managementLinks.push({ to: auditPath, label: t("audit.title"), icon: History });
    }

    return (
        <WorkspaceShell
            sidebarLabel={t("accounts.accountOverview")}
            sidebarToggleLabel={t("accounts.toggleSidebar")}
            sidebarCloseLabel={t("accounts.closeSidebar")}
            navbar={t(
                subscriptionOpen
                    ? "accounts.subscription"
                    : teamOpen
                      ? "accounts.navTeam"
                      : cardsOpen
                        ? "accounts.navCards"
                        : walletsOpen
                          ? "wallets.title"
                          : cardholdersOpen
                            ? "cardholders.title"
                            : bankAccountsOpen
                              ? "accounts.navBankAccounts"
                              : settingsOpen
                                ? "settings.title"
                                : myCardsOpen
                                  ? "accounts.navMyCards"
                                  : myTransactionsOpen
                                    ? "accounts.navMyTransactions"
                                    : transactionsOpen
                                      ? "accounts.navTransactions"
                                      : auditOpen
                                        ? "audit.title"
                                        : inboxOpen
                                          ? "inbox.title"
                                          : "accounts.home",
            )}
            navbarActions={
                <div className="relative flex items-center gap-2">
                    <SupportLink />
                    {accountRole && (
                        <NotificationBell
                            key={accountRole}
                            accountId={accountId}
                            audience={accountRole}
                        />
                    )}
                    <Dialog.Root
                        modal={false}
                        onOpenChange={(open) => {
                            if (!open) {
                                cancelThemeClose();
                                setThemeOpen(false);
                            }
                        }}
                    >
                        <Dialog.Trigger
                            aria-label={t("accounts.profileMenu")}
                            className="grid size-9 place-items-center rounded-full bg-accent font-display text-xs font-bold text-brand-leaf hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring"
                        >
                            <span aria-hidden="true">{initials}</span>
                        </Dialog.Trigger>
                        <Dialog.Content
                            aria-describedby={undefined}
                            className={cn(
                                profileMenuStyles.panel,
                                "absolute top-full right-0 mt-2 motion-safe:slide-in-from-top-2",
                            )}
                        >
                            <Dialog.Title className="sr-only">
                                {t("accounts.profileMenu")}
                            </Dialog.Title>
                            <ProfileMenuCard
                                roleLabel={accountRole && roleLabel(t, accountRole)}
                                SettingsItem={Dialog.Close}
                            />
                            <PermissionGate
                                accountId={accountId}
                                permission="account.settings.manage"
                            >
                                <Dialog.Close asChild>
                                    <Link
                                        to={`${accountPath}/settings`}
                                        className={profileMenuStyles.item}
                                    >
                                        <Settings aria-hidden="true" size={16} />
                                        {t("accounts.accountSettings")}
                                    </Link>
                                </Dialog.Close>
                            </PermissionGate>
                            <div role="separator" className={profileMenuStyles.separator} />
                            <div
                                className="relative"
                                onPointerEnter={cancelThemeClose}
                                onPointerMove={() => setThemeOpen(true)}
                                onPointerLeave={closeThemeSoon}
                            >
                                <button
                                    type="button"
                                    aria-haspopup="true"
                                    aria-expanded={themeOpen}
                                    onClick={() => setThemeOpen(true)}
                                    className={cn(profileMenuStyles.item, "w-full text-left")}
                                >
                                    <SunMoon aria-hidden="true" size={16} />
                                    <span className="flex-1">{t("accounts.theme")}</span>
                                    <ChevronLeft aria-hidden="true" size={14} />
                                </button>
                                {themeOpen && (
                                    <div
                                        role="group"
                                        aria-label={t("accounts.theme")}
                                        onPointerEnter={cancelThemeClose}
                                        className={cn(
                                            profileMenuStyles.themes,
                                            "absolute top-full right-0 z-10 sm:top-0 sm:right-full",
                                        )}
                                    >
                                        {(["system", "light", "dark"] as const).map(
                                            (option: Theme) => (
                                                <button
                                                    key={option}
                                                    type="button"
                                                    aria-pressed={theme === option}
                                                    onClick={() => {
                                                        cancelThemeClose();
                                                        dispatch(setTheme(option));
                                                        setThemeOpen(false);
                                                    }}
                                                    className={cn(
                                                        profileMenuStyles.item,
                                                        "w-full gap-2 text-left",
                                                    )}
                                                >
                                                    <span className="flex-1">
                                                        {t(`home.${option}`)}
                                                    </span>
                                                    {theme === option && (
                                                        <Check aria-hidden="true" size={15} />
                                                    )}
                                                </button>
                                            ),
                                        )}
                                    </div>
                                )}
                            </div>
                            <div role="separator" className={profileMenuStyles.separator} />
                            <Dialog.Close asChild>
                                <Link to="/app/accounts" className={profileMenuStyles.item}>
                                    <ArrowLeft aria-hidden="true" size={16} />
                                    {t("accounts.allAccounts")}
                                </Link>
                            </Dialog.Close>
                            {canManageSubscription && (
                                <>
                                    <div role="separator" className={profileMenuStyles.separator} />
                                    <Dialog.Close asChild>
                                        <Link
                                            to={subscriptionPath}
                                            className={profileMenuStyles.item}
                                        >
                                            <CreditCard aria-hidden="true" size={16} />
                                            {t("accounts.subscription")}
                                        </Link>
                                    </Dialog.Close>
                                </>
                            )}
                            <div role="separator" className={profileMenuStyles.separator} />
                            {logoutError != null && (
                                <p role="alert" className="px-3 py-1 text-xs text-danger">
                                    {getApiError(logoutError, t).message}
                                </p>
                            )}
                            <button
                                type="button"
                                onClick={signOut}
                                disabled={signingOut}
                                className={cn(
                                    profileMenuStyles.item,
                                    "w-full text-left disabled:opacity-50",
                                )}
                            >
                                <LogOut aria-hidden="true" size={16} />
                                {t(signingOut ? "home.signingOut" : "home.signOut")}
                            </button>
                        </Dialog.Content>
                    </Dialog.Root>
                </div>
            }
            sidebar={(collapsed, portalContainer) => (
                <WorkspaceSidebar
                    collapsed={collapsed}
                    label={t("accounts.accountOverview")}
                    comingSoon={t("accounts.navComingSoon")}
                    upgrade={
                        canManageSubscription && !subscriptionOpen
                            ? { to: subscriptionPath, label: t("accounts.upgrade") }
                            : undefined
                    }
                    accountSwitcher={
                        name ? (
                            <AccountSwitcher
                                accountId={accountId}
                                name={name}
                                planName={planName}
                                collapsed={collapsed}
                                section={subscriptionOpen ? "subscription" : undefined}
                                portalContainer={portalContainer}
                            />
                        ) : undefined
                    }
                    groups={[
                        {
                            label: t("accounts.navWorkspace"),
                            links: [
                                {
                                    to: accountPath,
                                    label: t("accounts.overview"),
                                    icon: LayoutDashboard,
                                },
                                ...(canViewWallets
                                    ? [
                                          {
                                              to: transactionsPath,
                                              label: t("accounts.navTransactions"),
                                              icon: ArrowLeftRight,
                                              matchChildren: true,
                                          },
                                      ]
                                    : []),
                                ...(canManageCards
                                    ? [
                                          {
                                              to: cardsPath,
                                              label: t("accounts.navCards"),
                                              icon: CreditCard,
                                              matchChildren: true,
                                          },
                                      ]
                                    : []),
                                ...(canManageCardholders
                                    ? [
                                          {
                                              to: cardholdersPath,
                                              label: t("cardholders.title"),
                                              icon: ContactRound,
                                              matchChildren: true,
                                          },
                                      ]
                                    : []),
                                ...(canViewWallets
                                    ? [
                                          {
                                              to: walletsPath,
                                              label: t("wallets.title"),
                                              icon: WalletCards,
                                              matchChildren: true,
                                          },
                                      ]
                                    : []),
                                ...(canManageSettings
                                    ? [
                                          {
                                              to: bankAccountsPath,
                                              label: t("accounts.navBankAccounts"),
                                              icon: Landmark,
                                          },
                                      ]
                                    : []),
                            ],
                        },
                        {
                            label: t("accounts.navPersonal"),
                            links: [
                                {
                                    to: "/app/support",
                                    label: t("tickets.title"),
                                    icon: Headset,
                                },
                                {
                                    to: inboxPath,
                                    label: t("inbox.title"),
                                    icon: Bell,
                                },
                                {
                                    to: myCardsPath,
                                    label: t("accounts.navMyCards"),
                                    icon: IdCard,
                                },
                                {
                                    to: myTransactionsPath,
                                    label: t("accounts.navMyTransactions"),
                                    icon: ReceiptText,
                                    matchChildren: true,
                                },
                            ],
                        },
                        ...(managementLinks.length
                            ? [{ label: t("accounts.navManagement"), links: managementLinks }]
                            : []),
                    ]}
                />
            )}
        >
            <Suspense
                fallback={
                    <p role="status" className="text-sm text-muted-foreground">
                        {t("route.loading")}
                    </p>
                }
            >
                <Outlet />
            </Suspense>
        </WorkspaceShell>
    );
}
