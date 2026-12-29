package com.jexis.jexis_backend.account.presentation;

import com.jexis.jexis_backend.account.application.security.AccountAuthorization;
import com.jexis.jexis_backend.account.application.dto.AccountOverviewResponse;
import com.jexis.jexis_backend.account.application.dto.AccountOverviewResponse.PendingTransferGroup;
import com.jexis.jexis_backend.account.application.useCases.*;
import com.jexis.jexis_backend.account.domain.entities.Account;
import com.jexis.jexis_backend.auth.application.dto.AuthUser;
import com.jexis.jexis_backend.authorization.application.useCases.GetAccountAuthorizationsUseCase;
import com.jexis.jexis_backend.authorization.application.useCases.GetCardAuthorizationsUseCase;
import com.jexis.jexis_backend.authorization.application.useCases.GetMemberAuthorizationsUseCase;
import com.jexis.jexis_backend.authorization.domain.entities.Authorization;
import com.jexis.jexis_backend.authorization.domain.enums.AuthorizationStatus;
import com.jexis.jexis_backend.card.application.useCases.GetAccountCardsUseCase;
import com.jexis.jexis_backend.card.application.useCases.GetCardUseCase;
import com.jexis.jexis_backend.card.application.useCases.GetCardSpendingLimitUsageUseCase;
import com.jexis.jexis_backend.card.domain.entities.Card;
import com.jexis.jexis_backend.card.presentation.AccountCardController;
import com.jexis.jexis_backend.common.dtoHelpers.DtoHelper;
import com.jexis.jexis_backend.cardholder.application.security.CardHolderAuthorization;
import com.jexis.jexis_backend.cardholder.domain.entities.CardHolder;
import com.jexis.jexis_backend.common.web.error.GlobalExceptionHandler;
import com.jexis.jexis_backend.externalAccount.application.security.ExternalAccountAuthorization;
import com.jexis.jexis_backend.externalAccount.application.useCases.GetAccountExternalAccountsUseCase;
import com.jexis.jexis_backend.externalAccount.application.useCases.GetCurrentExternalBanksUseCase;
import com.jexis.jexis_backend.externalAccount.application.useCases.GetExternalAccountUseCase;
import com.jexis.jexis_backend.externalAccount.domain.entities.ExternalAccount;
import com.jexis.jexis_backend.externalAccount.presentation.ExternalAccountController;
import com.jexis.jexis_backend.invoice.application.security.InvoiceAuthorization;
import com.jexis.jexis_backend.invoice.application.useCases.GetInvoiceUseCase;
import com.jexis.jexis_backend.invoice.application.useCases.GetSubscriptionInvoicesUseCase;
import com.jexis.jexis_backend.invoice.application.useCases.PayInvoiceUseCase;
import com.jexis.jexis_backend.invoice.domain.entities.Invoice;
import com.jexis.jexis_backend.invoice.presentation.InvoiceController;
import com.jexis.jexis_backend.member.application.useCases.*;
import com.jexis.jexis_backend.member.application.security.MemberAuthorization;
import com.jexis.jexis_backend.member.domain.enums.Role;
import com.jexis.jexis_backend.member.infrastructure.MemberRepository;
import com.jexis.jexis_backend.subscription.application.dto.CreateCheckoutResult;
import com.jexis.jexis_backend.subscription.application.security.SubscriptionAuthorization;
import com.jexis.jexis_backend.subscription.application.useCases.*;
import com.jexis.jexis_backend.subscription.domain.entities.Subscription;
import com.jexis.jexis_backend.subscription.presentation.SubscriptionController;
import com.jexis.jexis_backend.transaction.application.useCases.GetTransactionUseCase;
import com.jexis.jexis_backend.transaction.application.useCases.GetTransactionsUseCase;
import com.jexis.jexis_backend.transaction.presentation.AccountTransactionController;
import com.jexis.jexis_backend.user.domain.enums.UserRole;
import com.jexis.jexis_backend.wallet.application.security.WalletAuthorization;
import com.stripe.model.AccountLink;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.NullSource;
import org.springframework.context.annotation.*;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.method.annotation.AuthenticationPrincipalArgumentResolver;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultMatcher;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.test.json.JsonCompareMode;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class AccountPermissionsControllerTest {
    @Configuration @EnableMethodSecurity
    static class Config {
        @Bean MemberRepository repository() { return mock(MemberRepository.class); }
        @Bean AccountAuthorization accountAuthorization(MemberRepository repository) {
            return new AccountAuthorization(new HasRoleUseCase(repository), new CanAccessUseCase(repository));
        }
        @Bean WalletAuthorization walletAuthorization(MemberRepository repo) {
            return new WalletAuthorization(new HasRoleUseCase(repo), null, null, null);
        }
        @Bean AccountPermissionsController permissions(AccountAuthorization authorization, MemberRepository repo,
                                                       WalletAuthorization walletAuthorization) {
            return new AccountPermissionsController(authorization, new MemberAuthorization(
                    new HasRoleUseCase(repo), new CanAccessUseCase(repo), new GetMemberUseCase(repo)),
                    walletAuthorization,
                    new CardHolderAuthorization(new HasRoleUseCase(repo), null));
        }
        @Bean DeleteAccountUseCase deleteAccount() { return mock(DeleteAccountUseCase.class); }
        @Bean GetAccountCardsUseCase getAccountCards() { return mock(GetAccountCardsUseCase.class); }
        @Bean GetCardAuthorizationsUseCase getCardAuthorizations() { return mock(GetCardAuthorizationsUseCase.class); }
        @Bean GetCardSpendingLimitUsageUseCase getCardSpendingLimitUsage() {
            return mock(GetCardSpendingLimitUsageUseCase.class);
        }
        @Bean AccountCardController cards(GetAccountCardsUseCase getAccountCards,
                GetCardAuthorizationsUseCase authorizations, GetCardSpendingLimitUsageUseCase usage) {
            return new AccountCardController(getAccountCards, mock(GetCardUseCase.class), authorizations, usage,
                    mock(DtoHelper.class));
        }
        @Bean GetTransactionsUseCase getTransactions() { return mock(GetTransactionsUseCase.class); }
        @Bean GetMemberAuthorizationsUseCase getMemberAuthorizations() {
            return mock(GetMemberAuthorizationsUseCase.class);
        }
        @Bean GetAccountAuthorizationsUseCase getAccountAuthorizations() {
            return mock(GetAccountAuthorizationsUseCase.class);
        }
        @Bean GetAccountOverviewUseCase getOverview() { return mock(GetAccountOverviewUseCase.class); }
        @Bean AccountOverviewController overview(GetAccountOverviewUseCase getOverview) {
            return new AccountOverviewController(getOverview);
        }
        @Bean AccountTransactionController transactions(GetTransactionsUseCase getTransactions,
                GetMemberAuthorizationsUseCase getMemberAuthorizations, GetAccountAuthorizationsUseCase getAccountAuthorizations) {
            return new AccountTransactionController(getTransactions, mock(GetTransactionUseCase.class),
                    getMemberAuthorizations, getAccountAuthorizations,
                    mock(com.jexis.jexis_backend.dispute.application.useCases.CreateDisputeUseCase.class));
        }
        @Bean GetUpdateLinkUseCase getUpdateLink() { return mock(GetUpdateLinkUseCase.class); }
        @Bean AccountController accounts(AccountAuthorization authorization, DeleteAccountUseCase deletion,
                GetUpdateLinkUseCase getUpdateLink) {
            return new AccountController(null, deletion, null, null, null, null, getUpdateLink,
                    mock(AccountOnboardingUseCase.class), authorization);
        }
        @Bean CreateBankAccountSessionUseCase bankSession() { return mock(CreateBankAccountSessionUseCase.class); }
        @Bean GetLinkedBankAccountsUseCase linkedBanks() { return mock(GetLinkedBankAccountsUseCase.class); }
        @Bean LinkPayoutBankUseCase payoutSetup() { return mock(LinkPayoutBankUseCase.class); }
        @Bean PayoutBankController payoutBanks(CreateBankAccountSessionUseCase bankSession,
                GetLinkedBankAccountsUseCase linkedBanks, LinkPayoutBankUseCase payoutSetup) {
            return new PayoutBankController(bankSession, linkedBanks, payoutSetup);
        }
        @Bean GetAccountExternalAccountsUseCase storedBanks() { return mock(GetAccountExternalAccountsUseCase.class); }
        @Bean GetCurrentExternalBanksUseCase currentBanks() { return mock(GetCurrentExternalBanksUseCase.class); }
        @Bean GetExternalAccountUseCase getExternalAccount() { return mock(GetExternalAccountUseCase.class); }
        @Bean ExternalAccountAuthorization externalAccountAuthorization(AccountAuthorization authorization,
                GetExternalAccountUseCase getExternalAccount) {
            return new ExternalAccountAuthorization(authorization, getExternalAccount);
        }
        @Bean ExternalAccountController externalAccounts(GetAccountExternalAccountsUseCase storedBanks,
                GetCurrentExternalBanksUseCase currentBanks, GetExternalAccountUseCase getExternalAccount) {
            return new ExternalAccountController(null, storedBanks, currentBanks, getExternalAccount,
                    mock(DtoHelper.class));
        }
        @Bean GetSubscriptionUseCase getSubscription() { return mock(GetSubscriptionUseCase.class); }
        @Bean GetInvoiceUseCase getInvoice() { return mock(GetInvoiceUseCase.class); }
        @Bean SubscriptionAuthorization subscriptionAuthorization(AccountAuthorization authorization,
                GetSubscriptionUseCase getSubscription) {
            return new SubscriptionAuthorization(authorization, getSubscription);
        }
        @Bean InvoiceAuthorization invoiceAuthorization(AccountAuthorization authorization, GetInvoiceUseCase getInvoice) {
            return new InvoiceAuthorization(getInvoice, authorization);
        }
        @Bean GetSubscriptionInvoicesUseCase getSubscriptionInvoices() {
            return mock(GetSubscriptionInvoicesUseCase.class);
        }
        @Bean InvoiceController invoices(GetSubscriptionInvoicesUseCase subscriptionInvoices) {
            return new InvoiceController(null, subscriptionInvoices, mock(PayInvoiceUseCase.class));
        }
        @Bean SubscriptionController subscriptions(GetSubscriptionUseCase getSubscription,
                GetSubscriptionInvoicesUseCase subscriptionInvoices) {
            var checkout = mock(CreateCheckoutUseCase.class);
            when(checkout.execute(any(), any())).thenReturn(CreateCheckoutResult.changedSubscription());
            return new SubscriptionController(null, checkout, getSubscription, mock(CreateSubscriptionUseCase.class),
                    mock(SetSubscriptionPaymentMethodUseCase.class), mock(ScheduleSubscriptionCancellationUseCase.class),
                    mock(CancelScheduledDowngradeUseCase.class), null, mock(GetEffectiveSubscriptionEntitlementsUseCase.class),
                    null, mock(DtoHelper.class), null, mock(GetAccountBillingSubscriptionUseCase.class),
                    null, subscriptionInvoices, mock(GetSubscriptionPaymentMethodUseCase.class));
        }
    }
    AnnotationConfigApplicationContext context;
    MockMvc mvc;
    MemberRepository repository;
    UUID accountId = UUID.randomUUID(), userId = UUID.randomUUID();

    @BeforeEach void setup() {
        context = new AnnotationConfigApplicationContext(Config.class);
        repository = context.getBean(MemberRepository.class);
        mvc = MockMvcBuilders.standaloneSetup(context.getBean(AccountPermissionsController.class),
                context.getBean(AccountController.class), context.getBean(AccountCardController.class),
                context.getBean(AccountTransactionController.class), context.getBean(AccountOverviewController.class),
                context.getBean(PayoutBankController.class), context.getBean(ExternalAccountController.class),
                context.getBean(SubscriptionController.class), context.getBean(InvoiceController.class))
                .setCustomArgumentResolvers(new AuthenticationPrincipalArgumentResolver())
                .setControllerAdvice(new GlobalExceptionHandler()).build();
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
                new AuthUser(userId, "Name", "test@example.com", true, List.of()), null, List.of()));
    }
    @AfterEach void cleanup() { SecurityContextHolder.clearContext(); context.close(); }

    void membership(Role role) {
        when(repository.existsByUserIdAndAccountId(userId, accountId)).thenReturn(true);
        when(repository.existsByUserIdAndAccountIdAndRole(userId, accountId, role)).thenReturn(true);
    }
    @Test void ownerHasAllPermissions() throws Exception {
        membership(Role.OWNER);
        mvc.perform(get("/accounts/{id}/permissions", accountId)).andExpect(status().isOk())
                .andExpect(content().json("""
                        ["account.settings.manage","account.delete","account.subscription.manage",
                         "account.onboarding.manage","account.cards.manage","account.members.manage",
                         "account.members.roles.edit","account.wallets.view","account.authorizations.view","account.audit.view",
                         "account.wallets.manage","account.cardholders.manage"]
                        """, JsonCompareMode.STRICT));
    }
    @Test void adminHasNoSubscriptionSettingsOrDeletionPermission() throws Exception {
        membership(Role.ADMIN);
        mvc.perform(get("/accounts/{id}/permissions", accountId)).andExpect(status().isOk())
                .andExpect(content().json("""
                        ["account.onboarding.manage","account.cards.manage",
                         "account.members.manage","account.wallets.view","account.authorizations.view","account.audit.view",
                         "account.cardholders.manage"]
                        """, JsonCompareMode.STRICT));
        mvc.perform(post("/accounts/{id}/delete", accountId)).andExpect(status().isForbidden());
        verifyNoInteractions(context.getBean(DeleteAccountUseCase.class));
    }
    @ParameterizedTest
    @EnumSource(Role.class)
    @NullSource
    void onlyAccountOwnersCanUseSubscriptionAndInvoiceEndpoints(Role role) throws Exception {
        if (role == null) {
            when(repository.existsByUserIdAndAccountIdAndRole(userId, UUID.randomUUID(), Role.OWNER))
                    .thenReturn(true);
            SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
                    new AuthUser(userId, "Name", "test@example.com", true, List.of(UserRole.ADMIN)), null, List.of()));
        } else {
            membership(role);
        }
        var account = new Account();
        account.setId(accountId);
        var subscription = new Subscription();
        subscription.setId(UUID.randomUUID());
        subscription.setAccount(account);
        when(context.getBean(GetSubscriptionUseCase.class).execute(subscription.getId())).thenReturn(subscription);
        var invoice = new Invoice();
        invoice.setId(UUID.randomUUID());
        invoice.setSubscription(subscription);
        when(context.getBean(GetInvoiceUseCase.class).execute(invoice.getId())).thenReturn(invoice);
        when(context.getBean(GetSubscriptionInvoicesUseCase.class).execute(subscription.getId(), 1, 20))
                .thenReturn(Page.empty());
        when(context.getBean(GetSubscriptionInvoicesUseCase.class).forAccount(accountId, null, null, null, 1, 20))
                .thenReturn(Page.empty());
        String purchase = """
                {"accountId":"%s","planId":"%s","paymentMethodId":"pm_test"}
                """.formatted(accountId, UUID.randomUUID());
        UUID subscriptionId = subscription.getId();
        ResultMatcher expected = role == Role.OWNER ? status().is2xxSuccessful() : status().isForbidden();

        mvc.perform(get("/accounts/{id}/active-subscription", accountId)).andExpect(expected);
        mvc.perform(get("/subscriptions/{id}", subscriptionId)).andExpect(expected);
        mvc.perform(get("/subscriptions/{id}/entitlements", subscriptionId)).andExpect(expected);
        mvc.perform(get("/subscriptions/{id}/payment-method", subscriptionId)).andExpect(expected);
        mvc.perform(post("/subscriptions/{id}/payment-method", subscriptionId)
                .contentType(MediaType.APPLICATION_JSON).content("{\"paymentMethodId\":\"pm_test\"}"))
                .andExpect(expected);
        mvc.perform(post("/subscriptions/checkout").contentType(MediaType.APPLICATION_JSON).content(purchase))
                .andExpect(expected);
        mvc.perform(post("/subscriptions/create").contentType(MediaType.APPLICATION_JSON).content(purchase))
                .andExpect(expected);
        mvc.perform(post("/subscriptions/{id}/cancel", subscriptionId)).andExpect(expected);
        mvc.perform(post("/subscriptions/{id}/cancel-downgrade", subscriptionId)).andExpect(expected);
        mvc.perform(post("/subscriptions/{id}/cancel-scheduled-downgrade", subscriptionId)).andExpect(expected);
        mvc.perform(get("/accounts/{id}/invoices", accountId)).andExpect(expected);
        mvc.perform(get("/invoices/subscription/{id}", subscriptionId)).andExpect(expected);
        mvc.perform(post("/invoices/pay/{id}", invoice.getId())).andExpect(expected);
    }
    @ParameterizedTest
    @EnumSource(value = Role.class, names = {"ADMIN", "MEMBER"})
    void nonOwnerCannotAccessSettingsOrBankEndpoints(Role role) throws Exception {
        membership(role);
        var account = new Account();
        account.setId(accountId);
        var bank = new ExternalAccount();
        bank.setId(UUID.randomUUID());
        bank.setAccount(account);
        when(context.getBean(GetExternalAccountUseCase.class).execute(bank.getId())).thenReturn(bank);

        mvc.perform(get("/accounts/{id}/get-update-link", accountId)).andExpect(status().isForbidden());
        mvc.perform(get("/accounts/{id}/linked-bank-accounts", accountId)).andExpect(status().isForbidden());
        mvc.perform(get("/accounts/{id}/external-accounts", accountId)).andExpect(status().isForbidden());
        mvc.perform(get("/accounts/{id}/external-accounts", accountId).param("current", "true"))
                .andExpect(status().isForbidden());
        mvc.perform(get("/external-accounts/{id}", bank.getId())).andExpect(status().isForbidden());
        mvc.perform(post("/accounts/{id}/bank-account-session", accountId)).andExpect(status().isForbidden());
        mvc.perform(post("/accounts/{id}/bank-account-session", accountId).param("manage", "true"))
                .andExpect(status().isForbidden());
        mvc.perform(post("/accounts/{id}/payout-bank-setup", accountId)).andExpect(status().isForbidden());
        mvc.perform(post("/accounts/{id}/payout-bank-setup/seti_test/complete", accountId))
                .andExpect(status().isForbidden());

        verifyNoInteractions(context.getBean(GetUpdateLinkUseCase.class), context.getBean(GetLinkedBankAccountsUseCase.class),
                context.getBean(GetAccountExternalAccountsUseCase.class), context.getBean(GetCurrentExternalBanksUseCase.class),
                context.getBean(CreateBankAccountSessionUseCase.class), context.getBean(LinkPayoutBankUseCase.class));
    }
    @Test void ownerCanOpenSettingsAndViewBanksForTheirAccount() throws Exception {
        membership(Role.OWNER);
        var updateLink = new AccountLink();
        updateLink.setUrl("https://example.com/account-update");
        when(context.getBean(GetUpdateLinkUseCase.class).execute(accountId)).thenReturn(updateLink);
        when(context.getBean(CreateBankAccountSessionUseCase.class).execute(accountId, true)).thenReturn("secret");

        mvc.perform(get("/accounts/{id}/get-update-link", accountId)).andExpect(status().isOk());
        mvc.perform(post("/accounts/{id}/bank-account-session", accountId).param("manage", "true"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.clientSecret").value("secret"));
        mvc.perform(get("/accounts/{id}/linked-bank-accounts", accountId)).andExpect(status().isOk());
        mvc.perform(get("/accounts/{id}/external-accounts", accountId).param("current", "true"))
                .andExpect(status().isOk());
        mvc.perform(get("/accounts/{id}/linked-bank-accounts", UUID.randomUUID())).andExpect(status().isForbidden());
    }
    @Test void memberHasNoManagementPermissionsAndCannotBypassUi() throws Exception {
        membership(Role.MEMBER);
        mvc.perform(get("/accounts/{id}/permissions", accountId)).andExpect(status().isOk())
                .andExpect(content().json("[]"));
        mvc.perform(post("/accounts/{id}/onboarding", accountId)).andExpect(status().isForbidden());
        mvc.perform(post("/accounts/{id}/delete", accountId)).andExpect(status().isForbidden());
        mvc.perform(get("/accounts/{id}/cards", accountId)).andExpect(status().isForbidden());
        mvc.perform(get("/accounts/{id}/cards/{cardId}", accountId, UUID.randomUUID())).andExpect(status().isForbidden());
        mvc.perform(get("/accounts/{id}/cards/{cardId}/authorizations", accountId, UUID.randomUUID()))
                .andExpect(status().isForbidden());
        mvc.perform(get("/accounts/{id}/cards/{cardId}/spending-limit-usage", accountId, UUID.randomUUID()))
                .andExpect(status().isForbidden());
        mvc.perform(get("/accounts/{id}/transactions", accountId)).andExpect(status().isForbidden());
        mvc.perform(get("/accounts/{id}/transactions/authorizations", accountId)).andExpect(status().isForbidden());
        mvc.perform(get("/accounts/{id}/overview", accountId)).andExpect(status().isForbidden());
        mvc.perform(get("/accounts/{id}/transactions/{transactionId}", accountId, UUID.randomUUID()))
                .andExpect(status().isForbidden());
        verifyNoInteractions(context.getBean(GetAccountCardsUseCase.class));
        verifyNoInteractions(context.getBean(GetCardAuthorizationsUseCase.class));
        verifyNoInteractions(context.getBean(GetAccountAuthorizationsUseCase.class));
        verifyNoInteractions(context.getBean(GetCardSpendingLimitUsageUseCase.class));
        verifyNoInteractions(context.getBean(GetAccountOverviewUseCase.class));
    }
    @Test void adminCanReadOverviewOnlyForTheirAccount() throws Exception {
        membership(Role.ADMIN);
        var getOverview = context.getBean(GetAccountOverviewUseCase.class);
        var emptyTransfers = new PendingTransferGroup(0, "0", List.of());
        when(getOverview.execute(accountId)).thenReturn(new AccountOverviewResponse("9007199254740993", "USD", 1,
                List.of(), new AccountOverviewResponse.CardPurchases("0", List.of()),
                new AccountOverviewResponse.CashFlow("0", "0", "0"),
                new AccountOverviewResponse.PendingTransfers(emptyTransfers, emptyTransfers), List.of()));
        mvc.perform(get("/accounts/{id}/overview", accountId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.availableBalance").value("9007199254740993"))
                .andExpect(jsonPath("$.walletCount").value(1))
                .andExpect(jsonPath("$.pendingTransfers.incoming.amount").value("0"))
                .andExpect(jsonPath("$.cashFlow.net").value("0"));
        mvc.perform(get("/accounts/{id}/overview", UUID.randomUUID())).andExpect(status().isForbidden());
        verify(getOverview).execute(accountId);
        verifyNoMoreInteractions(getOverview);
    }
    @Test void nonmemberCannotReadPermissions() throws Exception {
        mvc.perform(get("/accounts/{id}/permissions", accountId)).andExpect(status().isForbidden());
    }
    @Test void adminCanListCardsForTheirAccount() throws Exception {
        membership(Role.ADMIN);
        UUID walletId = UUID.randomUUID();
        UUID cardholderId = UUID.randomUUID();
        when(context.getBean(GetAccountCardsUseCase.class)
                .execute(accountId, walletId, cardholderId, 1, 20, null, null, null, null, null, null))
                .thenReturn(Page.empty());
        mvc.perform(get("/accounts/{id}/cards", accountId)
                .param("walletId", walletId.toString()).param("cardholderId", cardholderId.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(0));
        mvc.perform(get("/accounts/{id}/cards", accountId).param("pageSize", "101"))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/accounts/{id}/cards", UUID.randomUUID())).andExpect(status().isForbidden());
    }
    @Test void adminCanReadSpendingLimitUsageOnlyForTheirAccount() throws Exception {
        membership(Role.ADMIN);
        UUID cardId = UUID.randomUUID();
        var usage = context.getBean(GetCardSpendingLimitUsageUseCase.class);
        when(usage.execute(accountId, cardId)).thenReturn(List.of());
        mvc.perform(get("/accounts/{id}/cards/{cardId}/spending-limit-usage", accountId, cardId))
                .andExpect(status().isOk()).andExpect(content().json("[]"));
        mvc.perform(get("/accounts/{id}/cards/{cardId}/spending-limit-usage", UUID.randomUUID(), cardId))
                .andExpect(status().isForbidden());
        verify(usage).execute(accountId, cardId);
        verifyNoMoreInteractions(usage);
    }
    @Test void personalLimitUsageRequiresMembershipAndUsesTheSignedInUser() throws Exception {
        membership(Role.MEMBER);
        UUID cardId = UUID.randomUUID();
        var usage = context.getBean(GetCardSpendingLimitUsageUseCase.class);
        when(usage.executeForUser(accountId, cardId, userId)).thenReturn(List.of());
        String path = "/accounts/{id}/my-cards/{cardId}/spending-limit-usage";
        mvc.perform(get(path, accountId, cardId).param("userId", UUID.randomUUID().toString()))
                .andExpect(status().isOk()).andExpect(content().json("[]"));
        mvc.perform(get(path, UUID.randomUUID(), cardId)).andExpect(status().isForbidden());
        verify(usage).executeForUser(accountId, cardId, userId);
        verifyNoMoreInteractions(usage);
    }

    @Test void memberCanListOnlyTheirAssignedCardsForAnAccessibleAccount() throws Exception {
        membership(Role.MEMBER);
        var cards = context.getBean(GetAccountCardsUseCase.class);
        when(cards.executeForUser(accountId, userId, 1, 20, null, null, null)).thenReturn(Page.empty());

        mvc.perform(get("/accounts/{id}/my-cards", accountId).param("userId", UUID.randomUUID().toString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items").isEmpty());
        mvc.perform(get("/accounts/{id}/my-cards", accountId).param("pageSize", "101"))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/accounts/{id}/my-cards", UUID.randomUUID())).andExpect(status().isForbidden());
        verify(cards).executeForUser(accountId, userId, 1, 20, null, null, null);
        verifyNoMoreInteractions(cards);
    }
    @Test void adminCanListTransactionsForTheirAccount() throws Exception {
        membership(Role.ADMIN);
        UUID walletId = UUID.randomUUID();
        when(context.getBean(GetTransactionsUseCase.class)
                .executeForAccount(accountId, walletId, 1, 20, null, null, null, null, null, null))
                .thenReturn(Page.empty());
        mvc.perform(get("/accounts/{id}/transactions", accountId).param("walletId", walletId.toString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalItems").value(0));
        mvc.perform(get("/accounts/{id}/transactions", accountId).param("pageSize", "101"))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/accounts/{id}/transactions", UUID.randomUUID())).andExpect(status().isForbidden());
    }

    @Test void memberCanListTheirCardTransactionsForAnAccessibleAccount() throws Exception {
        membership(Role.MEMBER);
        var transactions = context.getBean(GetTransactionsUseCase.class);
        when(transactions.executeForUser(accountId, userId, 2, 20, "shop", null, null, null, null, null))
                .thenReturn(Page.empty());

        mvc.perform(get("/accounts/{id}/my-transactions", accountId)
                        .param("page", "2").param("search", "shop").param("userId", UUID.randomUUID().toString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.page").value(2))
                .andExpect(jsonPath("$.items").isEmpty());
        mvc.perform(get("/accounts/{id}/my-transactions", accountId).param("pageSize", "101"))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/accounts/{id}/my-transactions", UUID.randomUUID())).andExpect(status().isForbidden());
        verify(transactions).executeForUser(accountId, userId, 2, 20, "shop", null, null, null, null, null);
        verifyNoMoreInteractions(transactions);
    }

    @Test void adminCanListAuthorizationsForAnAccountCard() throws Exception {
        membership(Role.ADMIN);
        UUID cardId = UUID.randomUUID();
        String path = "/accounts/{id}/cards/{cardId}/authorizations";
        when(context.getBean(GetCardAuthorizationsUseCase.class)
                .execute(accountId, cardId, 2, 20, "shop", false, AuthorizationStatus.PENDING, null, null))
                .thenReturn(Page.empty());

        mvc.perform(get(path, accountId, cardId).param("page", "2").param("search", "shop")
                        .param("approved", "false").param("status", "PENDING"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page").value(2))
                .andExpect(jsonPath("$.totalItems").value(0));
        mvc.perform(get(path, accountId, cardId).param("pageSize", "101")).andExpect(status().isBadRequest());
        mvc.perform(get(path, UUID.randomUUID(), cardId)).andExpect(status().isForbidden());
    }

    @Test void personalAuthorizationsUseTheSignedInMemberAndReturnAMaskedCard() throws Exception {
        membership(Role.MEMBER);
        var authorizations = context.getBean(GetMemberAuthorizationsUseCase.class);
        Card card = mock(Card.class);
        when(card.getLast4()).thenReturn("4242");
        var decline = new Authorization("ia_test", null, card, false, 9007199254740993L, "usd",
                AuthorizationStatus.CLOSED);
        decline.setId(UUID.randomUUID());
        when(authorizations.executeForUser(accountId, userId, 1, 20, null, false, null, null, null))
                .thenReturn(new PageImpl<>(List.of(decline)));

        String path = "/accounts/{id}/my-transactions/authorizations";
        mvc.perform(get(path, accountId).param("approved", "false").param("userId", UUID.randomUUID().toString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].approved").value(false))
                .andExpect(jsonPath("$.items[0].amount").value("9007199254740993"))
                .andExpect(jsonPath("$.items[0].cardLast4").value("4242"))
                .andExpect(jsonPath("$.items[0].cardId").doesNotExist())
                .andExpect(jsonPath("$.items[0].walletId").doesNotExist());
        mvc.perform(get(path, UUID.randomUUID())).andExpect(status().isForbidden());
        verify(authorizations).executeForUser(accountId, userId, 1, 20, null, false, null, null, null);
        verifyNoMoreInteractions(authorizations);
    }

    @ParameterizedTest
    @EnumSource(value = Role.class, names = {"OWNER", "ADMIN"})
    void managersCanListOnlyTheirAccountAuthorizations(Role role) throws Exception {
        membership(role);
        var authorizations = context.getBean(GetAccountAuthorizationsUseCase.class);
        var card = new Card();
        var cardHolder = new CardHolder();
        cardHolder.setName("Alex Taylor");
        card.setCardHolder(cardHolder);
        card.setLast4("4242");
        var decline = new Authorization("ia_test", null, card, false, 9007199254740993L, "usd",
                AuthorizationStatus.CLOSED);
        decline.setId(UUID.randomUUID());
        decline.setDeclineReason("verification_failed");
        when(authorizations.execute(accountId, 2, 20, "shop", false, AuthorizationStatus.CLOSED, null, null))
                .thenReturn(new PageImpl<>(List.of(decline)));

        String path = "/accounts/{id}/transactions/authorizations";
        mvc.perform(get(path, accountId).param("page", "2").param("search", "shop")
                        .param("approved", "false").param("status", "CLOSED"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.page").value(2))
                .andExpect(jsonPath("$.items[0].cardholderName").value("Alex Taylor"))
                .andExpect(jsonPath("$.items[0].cardLast4").value("4242"))
                .andExpect(jsonPath("$.items[0].amount").value("9007199254740993"))
                .andExpect(jsonPath("$.items[0].declineReason").value("verification_failed"))
                .andExpect(jsonPath("$.items[0].stripeAuthorizationId").doesNotExist());
        mvc.perform(get(path, accountId).param("pageSize", "101")).andExpect(status().isBadRequest());
        mvc.perform(get(path, UUID.randomUUID())).andExpect(status().isForbidden());
        verify(authorizations).execute(accountId, 2, 20, "shop", false, AuthorizationStatus.CLOSED, null, null);
        verifyNoMoreInteractions(authorizations);
    }
}
