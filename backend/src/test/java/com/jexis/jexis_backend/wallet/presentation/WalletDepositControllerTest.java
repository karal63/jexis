package com.jexis.jexis_backend.wallet.presentation;

import com.jexis.jexis_backend.account.domain.entities.Account;
import com.jexis.jexis_backend.auth.application.dto.AuthUser;
import com.jexis.jexis_backend.common.web.error.GlobalExceptionHandler;
import com.jexis.jexis_backend.member.application.useCases.HasRoleUseCase;
import com.jexis.jexis_backend.member.domain.enums.Role;
import com.jexis.jexis_backend.wallet.application.security.WalletAuthorization;
import com.jexis.jexis_backend.wallet.application.useCases.GetDepositDetails;
import com.jexis.jexis_backend.wallet.application.useCases.GetWalletUseCase;
import com.jexis.jexis_backend.wallet.domain.entities.Wallet;
import com.stripe.StripeClient;
import com.stripe.model.treasury.FinancialAccount;
import com.stripe.net.RequestOptions;
import com.stripe.param.treasury.FinancialAccountRetrieveParams;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class WalletDepositControllerTest {
    @Configuration
    @EnableMethodSecurity
    static class Config {
        @Bean GetWalletUseCase wallets() { return mock(GetWalletUseCase.class); }
        @Bean HasRoleUseCase roles() { return mock(HasRoleUseCase.class); }
        @Bean StripeClient stripe() { return mock(StripeClient.class, RETURNS_DEEP_STUBS); }

        @Bean WalletAuthorization walletAuthorization(HasRoleUseCase roles, GetWalletUseCase wallets) {
            return new WalletAuthorization(roles, wallets, null, null);
        }

        @Bean WalletDepositController controller(GetWalletUseCase wallets, StripeClient stripe) {
            return new WalletDepositController(new GetDepositDetails(wallets, stripe));
        }
    }

    private static final String PATH = "/accounts/{accountId}/wallets/{walletId}/deposit-details";
    private final UUID accountId = UUID.randomUUID(), walletId = UUID.randomUUID(), userId = UUID.randomUUID();
    private final AnnotationConfigApplicationContext context = new AnnotationConfigApplicationContext(Config.class);
    private final StripeClient stripe = context.getBean(StripeClient.class);
    private final FinancialAccount financial = new FinancialAccount();
    private final MockMvc mvc = MockMvcBuilders.standaloneSetup(context.getBean(WalletDepositController.class))
            .setControllerAdvice(new GlobalExceptionHandler()).build();

    @BeforeEach
    void setUp() {
        var account = new Account();
        account.setId(accountId);
        account.setConnectAccountId("acct_test");
        when(context.getBean(GetWalletUseCase.class).execute(walletId))
                .thenReturn(new Wallet("Operations", "fa_test", account));
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
                new AuthUser(userId, "Test", "test@example.com", true, List.of()), null, List.of()));
    }

    @AfterEach
    void close() {
        SecurityContextHolder.clearContext();
        context.close();
    }

    private void owner() throws Exception {
        when(context.getBean(HasRoleUseCase.class).execute(userId, accountId, Role.OWNER)).thenReturn(true);
        var aba = new FinancialAccount.FinancialAddress.Aba();
        aba.setAccountHolderName("Acme Ltd");
        aba.setBankName("Test Bank");
        aba.setAccountNumber("0012345678");
        aba.setRoutingNumber("011000000");
        var address = new FinancialAccount.FinancialAddress();
        address.setAba(aba);
        address.setType("aba");
        address.setSupportedNetworks(List.of("ach", "domestic_wire_us", "other"));
        financial.setFinancialAddresses(List.of(address));
        financial.setStatus("open");
        financial.setSupportedCurrencies(List.of("usd"));
        financial.setActiveFeatures(List.of("financial_addresses.aba"));
        financial.setId("fa_test");
        when(stripe.v1().treasury().financialAccounts().retrieve(eq("fa_test"),
                argThat((FinancialAccountRetrieveParams p) -> p.getExpand().contains("financial_addresses.aba.account_number")),
                argThat((RequestOptions o) -> "acct_test".equals(o.getStripeAccount())))).thenReturn(financial);
    }

    @Test
    void returnsNonCacheableBankDetailsOnlyForOwners() throws Exception {
        owner();
        mvc.perform(get(PATH, accountId, walletId)).andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.status").value("ACTIVE"))
                .andExpect(jsonPath("$.accountHolderName").value("Acme Ltd"))
                .andExpect(jsonPath("$.accountNumber").value("0012345678"))
                .andExpect(jsonPath("$.routingNumber").value("011000000"))
                .andExpect(jsonPath("$.testMode").value(true))
                .andExpect(jsonPath("$.supportedNetworks").value(org.hamcrest.Matchers.contains("ach", "us_domestic_wire")));
    }

    @Test
    void rejectsAdminAndWrongAccountBeforeStripe() throws Exception {
        var roles = context.getBean(HasRoleUseCase.class);
        when(roles.execute(userId, accountId, Role.ADMIN)).thenReturn(true);
        mvc.perform(get(PATH, accountId, walletId)).andExpect(status().isForbidden());
        UUID other = UUID.randomUUID();
        when(roles.execute(userId, other, Role.OWNER)).thenReturn(true);
        mvc.perform(get(PATH, other, walletId)).andExpect(status().isForbidden());
        verifyNoInteractions(stripe);
    }

    @Test
    void withholdsPendingRestrictedClosedOrIncompleteDetails() throws Exception {
        owner();
        financial.setPendingFeatures(List.of("financial_addresses.aba"));
        assertUnavailable("PENDING");
        financial.setPendingFeatures(List.of());
        var restrictions = new FinancialAccount.PlatformRestrictions();
        restrictions.setInboundFlows("restricted");
        financial.setPlatformRestrictions(restrictions);
        assertUnavailable("UNAVAILABLE");
        financial.setPlatformRestrictions(null);
        financial.setStatus("closed");
        assertUnavailable("UNAVAILABLE");
        financial.setStatus("open");
        financial.getFinancialAddresses().get(0).getAba().setAccountNumber(null);
        assertUnavailable("UNAVAILABLE");
    }

    private void assertUnavailable(String expected) throws Exception {
        mvc.perform(get(PATH, accountId, walletId)).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value(expected))
                .andExpect(jsonPath("$.accountNumber").doesNotExist())
                .andExpect(jsonPath("$.routingNumber").doesNotExist());
    }
}
