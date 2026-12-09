package com.jexis.jexis_backend.externalAccount.application.useCases;

import com.jexis.jexis_backend.account.application.useCases.GetAccountByStripeIdUseCase;
import com.jexis.jexis_backend.account.domain.entities.Account;
import com.jexis.jexis_backend.common.logging.AsyncLogger;
import com.jexis.jexis_backend.externalAccount.domain.entities.ExternalAccount;
import com.jexis.jexis_backend.externalAccount.infrastructure.ExternalAccountRepository;
import com.stripe.model.BankAccount;
import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Optional;

@Service
@RequiredArgsConstructor
public class SynchronizeExternalAccountUseCase {
    private final ExternalAccountRepository repo;
    private final AsyncLogger logger;
    private final GetAccountByStripeIdUseCase getAccountByStripeIdUseCase;
    private final EntityManager entityManager;

    @Transactional
    public void execute(BankAccount stripeExternalAccount) {
        Account account = getAccountByStripeIdUseCase.execute(stripeExternalAccount.getAccount());
        execute(account, stripeExternalAccount);
    }

    @Transactional
    public Optional<ExternalAccount> execute(Account account, BankAccount stripeExternalAccount) {
        entityManager.createNativeQuery(
                        "SELECT pg_advisory_xact_lock(hashtext(?1))")
                .setParameter(1, stripeExternalAccount.getId())
                .getSingleResult();

        Optional<ExternalAccount> externalAccount = repo.findByStripeExternalAccountId(stripeExternalAccount.getId());
        boolean isDefault = Boolean.TRUE.equals(stripeExternalAccount.getDefaultForCurrency());
        String bankName = java.util.Objects.toString(stripeExternalAccount.getBankName(), "");

        if (externalAccount.isPresent()) {
            ExternalAccount bank = externalAccount.get();
            if (bank.isDeleted() || !bank.getAccount().getId().equals(account.getId())) return Optional.empty();
            bank.setBankName(bankName);
            bank.setLast4(stripeExternalAccount.getLast4());
            bank.setCountry(stripeExternalAccount.getCountry());
            bank.setCurrency(stripeExternalAccount.getCurrency());
            bank.setDefault(isDefault);
            return Optional.of(bank);
        }

        ExternalAccount bank = repo.save(new ExternalAccount(account, stripeExternalAccount.getId(),
                bankName, stripeExternalAccount.getLast4(), stripeExternalAccount.getCountry(),
                stripeExternalAccount.getCurrency(), isDefault));
        logger.info("INFO", "External account created");
        return Optional.of(bank);
    }
}
