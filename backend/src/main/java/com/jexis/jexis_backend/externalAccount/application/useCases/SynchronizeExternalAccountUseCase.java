package com.jexis.jexis_backend.externalAccount.application.useCases;

import com.jexis.jexis_backend.audit.application.TransferAudit;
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

import java.time.LocalDateTime;
import java.util.Optional;

@Service
@RequiredArgsConstructor
public class SynchronizeExternalAccountUseCase {
    private final ExternalAccountRepository repo;
    private final AsyncLogger logger;
    private final GetAccountByStripeIdUseCase getAccountByStripeIdUseCase;
    private final EntityManager entityManager;
    private final TransferAudit audit;

    @Transactional
    public void webhook(String connectId, BankAccount bank, boolean deleted) {
        if (connectId == null || (bank.getAccount() != null && !connectId.equals(bank.getAccount()))) {
            throw new IllegalStateException("Bank belongs to another connected account");
        }
        Account account = getAccountByStripeIdUseCase.execute(connectId);
        if (!deleted) {
            execute(account, bank);
            return;
        }

        lock(bank.getId());
        var existing = repo.findByStripeExternalAccountId(bank.getId());
        // Retain a tombstone if deletion arrives before the creation webhook.
        var local = existing.orElseGet(() -> new ExternalAccount(account, bank.getId(),
                java.util.Objects.toString(bank.getBankName(), ""), java.util.Objects.toString(bank.getLast4(), ""),
                java.util.Objects.toString(bank.getCountry(), ""), java.util.Objects.toString(bank.getCurrency(), ""), false));
        if (local.isDeleted() || !local.getAccount().getId().equals(account.getId())) return;
        local.setIsDeleted(true);
        local.setDeletedAt(LocalDateTime.now());
        audit.bank(repo.save(local), false);
    }

    private void lock(String id) {
        entityManager.createNativeQuery("SELECT pg_advisory_xact_lock(hashtext(?1))")
                .setParameter(1, id).getSingleResult();
    }

    @Transactional
    public Optional<ExternalAccount> execute(Account account, BankAccount stripeExternalAccount) {
        lock(stripeExternalAccount.getId());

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
        audit.bank(bank, true);
        logger.info("INFO", "External account created");
        return Optional.of(bank);
    }
}
