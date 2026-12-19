package com.jexis.jexis_backend.account.application.useCases;

import com.jexis.jexis_backend.audit.application.RecordAuditLogUseCase;
import org.springframework.transaction.annotation.Transactional;

import com.jexis.jexis_backend.stripe.application.useCases.RetrieveAccountByIdUseCase;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import com.jexis.jexis_backend.account.domain.entities.Account;
import com.jexis.jexis_backend.account.infrastructure.AccountRepository;
import com.stripe.model.Address;
import com.jexis.jexis_backend.audit.domain.AuditLog.Change;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.Objects;

@Service
@Transactional
@RequiredArgsConstructor
public class EditAccountUseCase {
    private final RecordAuditLogUseCase audit;
    private final AccountRepository accountRepo;
    private final RetrieveAccountByIdUseCase retrieveAccountByIdUseCase;

    private static java.util.List<String> address(Account a) {
        return Arrays.asList(a.getCity(), a.getCountry(), a.getLine1(), a.getLine2(), a.getPostalCode(), a.getState());
    }

    public void execute(String accountId) {
        com.stripe.model.Account stripeAccount = retrieveAccountByIdUseCase.execute(accountId);
        Account dbAccount = accountRepo.lockByConnectId(stripeAccount.getId())
                .orElseThrow(com.jexis.jexis_backend.account.domain.exception.AccountNotFoundException::new);
        var name = Arrays.asList(dbAccount.getFirstName(), dbAccount.getLastName());
        var previousAddress = address(dbAccount);
        var email = dbAccount.getEmail();
        var phone = dbAccount.getPhone();

        String businessType = stripeAccount.getBusinessType();
        Address address;
        if ("individual".equals(businessType)) {
            dbAccount.setFirstName(stripeAccount.getIndividual().getFirstName());
            dbAccount.setLastName(stripeAccount.getIndividual().getLastName());
            address = stripeAccount.getIndividual().getAddress();
            dbAccount.setPhone(stripeAccount.getIndividual().getPhone());
        } else if ("company".equals(businessType)
                || "non_profit".equals(businessType)
                || "government_entity".equals(businessType)) {
            dbAccount.setFirstName(stripeAccount.getCompany().getName());
            dbAccount.setLastName(stripeAccount.getBusinessProfile().getName());
            address = stripeAccount.getCompany().getAddress();
            dbAccount.setPhone(stripeAccount.getCompany().getPhone());
        } else {
            return;
        }
        dbAccount.setCity(address.getCity());
        dbAccount.setCountry(address.getCountry());
        dbAccount.setLine1(address.getLine1());
        dbAccount.setLine2(address.getLine2());
        dbAccount.setPostalCode(address.getPostalCode());
        dbAccount.setState(address.getState());
        dbAccount.setEmail(stripeAccount.getEmail());

        accountRepo.save(dbAccount);
        var changes = new LinkedHashMap<String, Change>();
        var updated = new Change(null, "UPDATED");
        if (!name.equals(Arrays.asList(dbAccount.getFirstName(), dbAccount.getLastName()))) changes.put("name", updated);
        if (!previousAddress.equals(address(dbAccount))) changes.put("address", updated);
        if (!Objects.equals(email, dbAccount.getEmail())) changes.put("email", updated);
        if (!Objects.equals(phone, dbAccount.getPhone())) changes.put("phone", updated);
        audit.accountUpdated(dbAccount.getId(), changes);
    }
}
