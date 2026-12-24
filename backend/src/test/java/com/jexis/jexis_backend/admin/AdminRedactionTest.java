package com.jexis.jexis_backend.admin;

import com.jexis.jexis_backend.account.domain.entities.Account;
import com.jexis.jexis_backend.admin.AdminAuthorization.Decision;
import com.jexis.jexis_backend.common.dtoHelpers.DtoHelper;
import com.jexis.jexis_backend.subscription.domain.entities.Subscription;
import com.jexis.jexis_backend.transaction.domain.entities.Transaction;
import com.jexis.jexis_backend.user.domain.entities.User;
import com.jexis.jexis_backend.wallet.domain.entities.Wallet;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import static org.assertj.core.api.Assertions.assertThat;

class AdminRedactionTest {
    private final DtoHelper dto = new DtoHelper(null);
    private final User owner = new User();
    private final Account company = new Account("office@example.org", "acct_test", owner);

    @AfterEach void clearRequest() {
        RequestContextHolder.resetRequestAttributes();
    }

    @Test void globalTransactionAccessMasksNestedContactsWithoutChangingTheCustomerView() {
        owner.setEmail("owner@example.org");
        owner.setPhoneNumber("+15551112222");
        company.setLine1("Private address");
        var wallet = new Wallet("Test", "fa_test", company);
        var transaction = new Transaction();
        transaction.setWallet(wallet);
        transaction.setRoutingNumber("123456789");

        var request = new MockHttpServletRequest();
        RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(request));
        var customer = dto.toTransactionDto(transaction);
        assertThat(customer.walletId().account().owner().email()).isEqualTo(owner.getEmail());
        assertThat(customer.walletId().account().line1()).isEqualTo(company.getLine1());
        assertThat(customer.routingNumber()).isEqualTo(transaction.getRoutingNumber());

        request.setAttribute(Decision.class.getName(),
                new Decision(UUID.randomUUID(), AdminPermission.TRANSACTIONS_READ, null));
        var admin = dto.toTransactionDto(transaction);
        assertThat(admin.routingNumber()).isNull();
        var nested = admin.walletId().account();
        assertThat(nested.line1()).isNull();
        assertThat(nested.email()).isEqualTo("o***@example.org");
        assertThat(nested.owner().phoneNumber()).isEqualTo("***2222");
        assertThat(nested.owner().email()).isEqualTo("o***@example.org");
    }

    @Test void subscriptionDirectoryUsesMaskedUserAndOwnerProjections() {
        owner.setEmail("owner@example.org");
        var subscription = new Subscription();
        subscription.setAccount(company);
        subscription.setUser(owner);
        var item = dto.toSubscriptionAdminDto(subscription);
        assertThat(item.user().email()).isEqualTo("o***@example.org");
        assertThat(item.account().owner().email()).isEqualTo("o***@example.org");
    }
}
