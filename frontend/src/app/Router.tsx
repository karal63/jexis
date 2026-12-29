import { financeReturn } from "@/features/admin/finance/scope";
import { useInvitationReturn } from "@/features/invitations/useInvitationReturn";
import { lazy, Suspense } from "react";
import {
    AccountMembershipBoundary,
    RequireAccountPermission,
} from "@/features/accounts/ui/AccountPermissionGuard";
import { Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";
const Tickets = lazy(() => import("@/features/support/Tickets"));
const AdminRoutes = lazy(() => import("@/pages/admin/AdminRoutes"));
const LandingPage = lazy(() => import("@/pages/landing/LandingPage"));
const LoginPage = lazy(() => import("@/pages/auth/LoginPage"));
const SignupPage = lazy(() => import("@/pages/auth/SignupPage"));
const ForgotPasswordPage = lazy(() => import("@/pages/auth/ForgotPasswordPage"));
const ResetPasswordPage = lazy(() => import("@/pages/auth/ResetPasswordPage"));
const InvitationPage = lazy(() => import("@/pages/accounts/InvitationPage"));
const AllAccountsPage = lazy(() => import("@/pages/accounts/AllAccountsPage"));
const AccountHome = lazy(() => import("@/app/routes/accounts/AccountHome"));
const AccountPage = lazy(() => import("@/pages/accounts/AccountPage"));
const AccountSettingsPage = lazy(() => import("@/pages/accounts/AccountSettingsPage"));
const BankAccountsPage = lazy(() => import("@/pages/accounts/BankAccountsPage"));
const SubscriptionPlansPage = lazy(() => import("@/pages/accounts/SubscriptionPlansPage"));
const AccountWorkspaceLayout = lazy(() => import("@/app/routes/accounts/AccountWorkspaceLayout"));
const NotificationsPage = lazy(() => import("@/pages/notifications/NotificationsPage"));
const AuditLogsPage = lazy(() => import("@/pages/audit/AuditLogsPage"));
const MembersPage = lazy(() => import("@/pages/members/MembersPage"));
const MemberDetailsPage = lazy(() => import("@/pages/members/MemberDetailsPage"));
const CardsPage = lazy(() => import("@/pages/cards/CardsPage"));
const CardDetailsPage = lazy(() => import("@/pages/cards/CardDetailsPage"));
const CardAuthorizationPage = lazy(() => import("@/pages/cards/CardAuthorizationPage"));
const MyCardsPage = lazy(() => import("@/pages/cards/MyCardsPage"));
const TransactionsPage = lazy(() => import("@/pages/transactions/TransactionsPage"));
const TransactionDetailsPage = lazy(() => import("@/pages/transactions/TransactionDetailsPage"));
const WalletsPage = lazy(() => import("@/pages/wallets/WalletsPage"));
const WalletDetailsPage = lazy(() => import("@/pages/wallets/WalletDetailsPage"));
const CardholdersPage = lazy(() => import("@/pages/cardholders/CardholdersPage"));
const CreateCardholderPage = lazy(() => import("@/pages/cardholders/CreateCardholderPage"));
const CardholderSetupPage = lazy(() => import("@/pages/cardholders/CardholderSetupPage"));
const CardholderDetailsPage = lazy(() => import("@/pages/cardholders/CardholderDetailsPage"));
const SettingsPage = lazy(() => import("@/pages/settings/SettingsPage"));
import { ActivationNotice } from "@/features/auth/ui/ActivationNotice";
import { useAppSelector } from "./hooks";
import { Button } from "@/shared/ui/button";
import { PageLoader } from "@/shared/ui/page-loader";
import { useI18n } from "@/shared/i18n/useI18n";

function RequireSession() {
    const status = useAppSelector((state) => state.session.status);
    const { pathname, search } = useLocation();
    const state = pathname.startsWith("/admin")
        ? { adminPath: financeReturn(pathname, search) }
        : null;
    return status === "authenticated" ? <Outlet /> : <Navigate to="/login" state={state} replace />;
}

function AccountLayout() {
    const user = useAppSelector((state) => state.session.user);
    if (!user || user.isActivated) return <Outlet />;

    return (
        <div className="grid h-dvh grid-rows-[auto_minmax(0,1fr)]">
            <ActivationNotice className="border-b border-brand-leaf/30 bg-brand-leaf/15 px-5 py-2 text-accent-foreground sm:px-8" />
            <div className="overflow-y-auto [&>main]:min-h-full [&>[data-workspace-shell]]:h-full">
                <Outlet />
            </div>
        </div>
    );
}

function GuestOnly() {
    const { destination } = useInvitationReturn();
    const status = useAppSelector((state) => state.session.status);
    return status === "authenticated" ? <Navigate to={destination} replace /> : <Outlet />;
}

export default function Router() {
    const { t } = useI18n();
    return (
        <Suspense fallback={<PageLoader label={t("route.loading")} />}>
            <Routes>
                <Route path="/" element={<LandingPage />} />
                <Route path="/reset-password" element={<ResetPasswordPage />} />
                <Route
                    path="/app/accounts/:accountId/cardholder-setup"
                    element={<CardholderSetupPage />}
                />
                <Route path="/invitations/:id" element={<InvitationPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route element={<GuestOnly />}>
                    <Route path="/signup" element={<SignupPage />} />
                    <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                </Route>
                <Route element={<RequireSession />}>
                    <Route path="/admin/*" element={<AdminRoutes />} />
                    <Route element={<AccountLayout />}>
                        <Route path="/app/support/:ticketId?" element={<Tickets />} />
                        <Route path="/app" element={<AccountHome />} />
                        <Route path="/app/accounts" element={<AllAccountsPage />} />
                        <Route
                            path="/app/accounts/:accountId"
                            element={<AccountMembershipBoundary />}
                        >
                            <Route element={<AccountWorkspaceLayout />}>
                                <Route index element={<AccountPage />} />
                                <Route path="notifications" element={<NotificationsPage />} />
                                <Route
                                    element={
                                        <RequireAccountPermission permission="account.settings.manage" />
                                    }
                                >
                                    <Route path="settings" element={<AccountSettingsPage />} />
                                    <Route path="bank-accounts" element={<BankAccountsPage />} />
                                </Route>
                                <Route
                                    element={
                                        <RequireAccountPermission permission="account.subscription.manage" />
                                    }
                                >
                                    <Route
                                        path="subscription"
                                        element={<SubscriptionPlansPage />}
                                    />
                                    <Route
                                        path="subscription/invoices"
                                        element={<SubscriptionPlansPage invoices />}
                                    />
                                </Route>
                                <Route
                                    element={
                                        <RequireAccountPermission permission="account.members.manage" />
                                    }
                                >
                                    <Route path="members" element={<MembersPage />} />
                                    <Route
                                        path="members/:memberId/:resource?"
                                        element={<MemberDetailsPage />}
                                    />
                                </Route>
                                <Route
                                    element={
                                        <RequireAccountPermission permission="account.audit.view" />
                                    }
                                >
                                    <Route path="audit-logs" element={<AuditLogsPage />} />
                                </Route>
                                <Route path="my-cards" element={<MyCardsPage />} />
                                <Route
                                    path="my-transactions"
                                    element={<TransactionsPage personal />}
                                />
                                <Route
                                    path="my-transactions/:transactionId"
                                    element={<TransactionDetailsPage personal />}
                                />
                                <Route
                                    path="my-transactions/authorizations"
                                    element={<TransactionsPage personal tab="authorizations" />}
                                />
                                <Route
                                    path="my-transactions/authorizations/:authorizationId"
                                    element={<CardAuthorizationPage personal />}
                                />
                                <Route
                                    element={
                                        <RequireAccountPermission permission="account.authorizations.view" />
                                    }
                                >
                                    <Route
                                        path="transactions/authorizations"
                                        element={<TransactionsPage tab="authorizations" />}
                                    />
                                    <Route
                                        path="transactions/authorizations/:authorizationId"
                                        element={<CardAuthorizationPage />}
                                    />
                                </Route>
                                <Route
                                    element={
                                        <RequireAccountPermission permission="account.cards.manage" />
                                    }
                                >
                                    <Route path="cards" element={<CardsPage />} />
                                    <Route
                                        path="cards/:cardId/:resource?"
                                        element={<CardDetailsPage />}
                                    />
                                    <Route
                                        path="cards/:cardId/authorizations/:authorizationId"
                                        element={<CardAuthorizationPage />}
                                    />
                                </Route>
                                <Route
                                    element={
                                        <RequireAccountPermission permission="account.wallets.view" />
                                    }
                                >
                                    <Route path="transactions" element={<TransactionsPage />} />
                                    <Route
                                        path="transactions/:transactionId"
                                        element={<TransactionDetailsPage />}
                                    />
                                    <Route path="wallets" element={<WalletsPage />} />
                                    <Route
                                        path="wallets/:walletId"
                                        element={<WalletDetailsPage />}
                                    />
                                </Route>
                                <Route
                                    element={
                                        <RequireAccountPermission permission="account.cardholders.manage" />
                                    }
                                >
                                    <Route path="cardholders" element={<CardholdersPage />} />
                                    <Route
                                        path="cardholders/new"
                                        element={<CreateCardholderPage />}
                                    />
                                    <Route
                                        path="cardholders/:cardholderId/:resource?"
                                        element={<CardholderDetailsPage />}
                                    />
                                </Route>
                            </Route>
                            <Route
                                element={
                                    <RequireAccountPermission permission="account.settings.manage" />
                                }
                            >
                                <Route
                                    path="external-account"
                                    element={<AccountPage bankAccountSetup />}
                                />
                            </Route>
                        </Route>
                    </Route>
                    <Route path="/app/settings" element={<SettingsPage />} />
                </Route>
                <Route
                    path="*"
                    element={
                        <main className="grid min-h-screen place-content-center gap-4 p-6">
                            <h1>{t("route.notFound")}</h1>
                            <Button to="/">{t("common.backToJexis")}</Button>
                        </main>
                    }
                />
            </Routes>
        </Suspense>
    );
}
