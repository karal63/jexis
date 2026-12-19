package com.jexis.jexis_backend.wallet.application.useCases;

import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import lombok.RequiredArgsConstructor;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import java.util.UUID;

import org.springframework.stereotype.Service;

import com.jexis.jexis_backend.wallet.domain.entities.Wallet;
import com.jexis.jexis_backend.wallet.domain.exceptions.WalletNotFoundException;
import com.jexis.jexis_backend.wallet.infrastructure.WalletRepository;

/**
 * GetWalletUseCase
 *
 * This service class implements the use case for retrieving a single wallet.
 * It contains only the business logic related to fetching wallet data, such as
 * interacting with the repository to retrieve a specific wallet.
 *
 * Author: Leo
 */
@Service
@RequiredArgsConstructor
public class GetWalletUseCase {
    private final WalletRepository repo;
    private final EntityManager em;

    @Transactional(propagation = Propagation.MANDATORY)
    public Wallet forUpdate(UUID id) {
        Wallet wallet = execute(id);
        // Authorization may have read this wallet before another request committed.
        em.refresh(wallet, LockModeType.PESSIMISTIC_WRITE);
        if (wallet.getIsDeleted()) throw new WalletNotFoundException();
        return wallet;
    }

    /**
     * Retrieves a single wallet
     * Interacts with the repository to fetch a specific wallet by its ID.
     *
     * @param walletId the ID of the wallet to retrieve
     * @return the retrieved wallet
     */
    public Wallet execute(UUID walletId) {
        return repo.findByIdAndIsDeletedFalse(walletId).orElseThrow(WalletNotFoundException::new);
    }
}
