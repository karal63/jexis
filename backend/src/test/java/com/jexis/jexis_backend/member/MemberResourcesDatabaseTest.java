package com.jexis.jexis_backend.member;

import com.jexis.jexis_backend.account.domain.entities.Account;
import com.jexis.jexis_backend.card.domain.entities.Card;
import com.jexis.jexis_backend.card.domain.enums.CardStatus;
import com.jexis.jexis_backend.card.infrastructure.CardRepository;
import com.jexis.jexis_backend.card.application.useCases.GetAccountCardsUseCase;
import com.jexis.jexis_backend.card.application.useCases.GetCardUseCase;
import com.jexis.jexis_backend.card.application.useCases.GetMemberCardsUseCase;
import com.jexis.jexis_backend.card.domain.exceptions.CardNotFoundException;
import com.jexis.jexis_backend.cardholder.domain.entities.CardHolder;
import com.jexis.jexis_backend.cardholder.application.useCases.GetAccountCardHoldersUseCase;
import com.jexis.jexis_backend.cardholder.domain.enums.CardHolderStatus;
import com.jexis.jexis_backend.cardholder.infrastructure.CardHolderRepository;
import com.jexis.jexis_backend.transaction.domain.entities.Transaction;
import com.jexis.jexis_backend.transaction.domain.enums.*;
import com.jexis.jexis_backend.transaction.domain.exceptions.TransactionNotFoundException;
import com.jexis.jexis_backend.transaction.infrastructure.TransactionRepository;
import com.jexis.jexis_backend.transaction.application.dto.AccountTransactionResponseDto;
import com.jexis.jexis_backend.transaction.application.useCases.GetMemberTransactionsUseCase;
import com.jexis.jexis_backend.transaction.application.useCases.GetTransactionsUseCase;
import com.jexis.jexis_backend.transaction.application.useCases.GetTransactionUseCase;
import com.jexis.jexis_backend.authorization.domain.entities.Authorization;
import com.jexis.jexis_backend.authorization.domain.enums.AuthorizationStatus;
import com.jexis.jexis_backend.authorization.infrastructure.AuthorizationRepository;
import com.jexis.jexis_backend.authorization.application.useCases.GetCardAuthorizationsUseCase;
import com.jexis.jexis_backend.authorization.application.useCases.GetMemberAuthorizationsUseCase;
import com.jexis.jexis_backend.dispute.domain.entities.Dispute;
import com.jexis.jexis_backend.dispute.domain.enums.DisputeStatus;
import com.jexis.jexis_backend.dispute.application.dto.DisputeReason;
import com.jexis.jexis_backend.dispute.infrastructure.DisputeRepository;
import com.jexis.jexis_backend.dispute.application.useCases.GetMemberDisputesUseCase;
import com.jexis.jexis_backend.member.application.useCases.GetMemberUseCase;
import com.jexis.jexis_backend.member.application.useCases.GetAccountMembersUseCase;
import com.jexis.jexis_backend.member.domain.exceptions.MemberNotFoundException;
import com.jexis.jexis_backend.member.infrastructure.MemberRepository;
import com.jexis.jexis_backend.member.domain.entities.Member;
import com.jexis.jexis_backend.member.domain.enums.Role;
import com.jexis.jexis_backend.user.domain.entities.User;
import com.jexis.jexis_backend.wallet.domain.entities.Wallet;
import com.jexis.jexis_backend.admin.AdminQuery;
import com.jexis.jexis_backend.externalAccount.domain.entities.ExternalAccount;
import com.jexis.jexis_backend.externalAccount.infrastructure.ExternalAccountRepository;
import com.jexis.jexis_backend.wallet.infrastructure.WalletRepository;
import jakarta.persistence.*;
import java.util.*;
import javax.sql.DataSource;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.*;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.orm.jpa.*;
import org.springframework.orm.jpa.vendor.HibernateJpaVendorAdapter;
import org.springframework.test.context.ContextConfiguration;
import org.springframework.test.context.junit.jupiter.SpringExtension;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.*;
import static org.assertj.core.api.Assertions.*;

@ExtendWith(SpringExtension.class)
@ContextConfiguration(classes = MemberResourcesDatabaseTest.Config.class)
@Transactional
class MemberResourcesDatabaseTest {
    @Configuration @EnableTransactionManagement
    @EnableJpaRepositories(basePackageClasses = {CardRepository.class, TransactionRepository.class,
            AuthorizationRepository.class, DisputeRepository.class, MemberRepository.class, CardHolderRepository.class,
            WalletRepository.class, ExternalAccountRepository.class})
    @Import({GetMemberUseCase.class, GetAccountMembersUseCase.class, GetAccountCardsUseCase.class,
            GetAccountCardHoldersUseCase.class, GetCardUseCase.class,
            GetMemberCardsUseCase.class, GetMemberTransactionsUseCase.class, GetTransactionsUseCase.class,
            GetTransactionUseCase.class,
            GetMemberAuthorizationsUseCase.class, GetCardAuthorizationsUseCase.class, GetMemberDisputesUseCase.class})
    static class Config {
        @Bean DataSource dataSource() {
            return new DriverManagerDataSource("jdbc:h2:mem:member_resources;MODE=PostgreSQL;NON_KEYWORDS=KEY,VALUE,INTERVAL;DB_CLOSE_DELAY=-1", "sa", "");
        }
        @Bean LocalContainerEntityManagerFactoryBean entityManagerFactory(DataSource ds) {
            var factory = new LocalContainerEntityManagerFactoryBean();
            factory.setDataSource(ds); factory.setPackagesToScan("com.jexis.jexis_backend");
            factory.setJpaVendorAdapter(new HibernateJpaVendorAdapter());
            factory.setJpaPropertyMap(Map.of("hibernate.hbm2ddl.auto", "create-drop"));
            return factory;
        }
        @Bean PlatformTransactionManager transactionManager(EntityManagerFactory emf) { return new JpaTransactionManager(emf); }
    }
    @PersistenceContext EntityManager em;
    @Autowired GetMemberCardsUseCase cards;
    @Autowired GetAccountCardsUseCase accountCards;
    @Autowired GetAccountCardHoldersUseCase accountCardholders;
    @Autowired GetCardUseCase getCard;
    @Autowired GetAccountMembersUseCase directory;
    @Autowired GetMemberUseCase getMember;
    @Autowired GetMemberTransactionsUseCase transactions;
    @Autowired GetTransactionsUseCase accountTransactions;
    @Autowired GetTransactionUseCase getTransaction;
    @Autowired GetMemberAuthorizationsUseCase authorizations;
    @Autowired GetCardAuthorizationsUseCase cardAuthorizations;
    @Autowired GetMemberDisputesUseCase disputes;
    @Autowired AuthorizationRepository authorizationRepository;
    @Autowired WalletRepository walletRepo;
    @Autowired ExternalAccountRepository bankRepo;
    @Autowired CardHolderRepository holderRepo;
    @Autowired CardRepository cardRepo;
    @Autowired TransactionRepository transactionRepo;
    @Autowired DisputeRepository disputeRepo;
    Account account;
    Member member;
    Card first, second, deleted, otherMember, otherCompany;

    @BeforeEach void seed() {
        User user = user(); account = account(user);
        member = new Member(account, user, Role.MEMBER); em.persist(member);
        first = records(account, user, false, "Alpha", 100L);
        second = records(account, user, false, "Beta", 200L);
        deleted = records(account, user, true, "Deleted", 300L);
        otherMember = records(account, user(), false, "Other member", 400L);
        otherCompany = records(account(user), user, false, "Other company", 500L);
        // Bank transfers have no member/card owner and must not appear in member lists.
        Wallet bankWallet = new Wallet("Bank", unique(), account); em.persist(bankWallet);
        em.persist(new Transaction(bankWallet, null, unique(), TransactionType.OUTBOUND_TRANSFER, 600L, "usd",
                TransactionStatus.COMPLETED, TransactionDirection.DEBIT));
        em.flush();
    }
    User user() {
        User u = new User("Test", "Member", unique() + "@example.com", unique(), "password", null, List.of());
        em.persist(u); return u;
    }
    String unique() { return UUID.randomUUID().toString(); }
    Account account(User owner) {
        Account a = new Account(unique() + "@example.com", unique(), owner); em.persist(a); return a;
    }
    Card records(Account account, User user, boolean deleted, String merchant, long amount) {
        Wallet wallet = new Wallet(merchant, unique(), account); em.persist(wallet);
        CardHolder holder = new CardHolder(unique(), account, user, "Test", "Street", "City", "State", "US", "12345", CardHolderStatus.active);
        em.persist(holder);
        Card card = new Card(unique(), holder, wallet, user, "4242", CardStatus.active, "visa", "virtual", "usd", 2030L);
        card.setIsDeleted(deleted); em.persist(card);
        Authorization auth = new Authorization(unique(), wallet, card, true, amount, "usd", AuthorizationStatus.CLOSED);
        auth.setMerchantName(merchant); em.persist(auth);
        Transaction transaction = new Transaction(wallet, unique(), unique(), TransactionType.CARD_TRANSACTION,
                amount, "usd", TransactionStatus.COMPLETED, TransactionDirection.DEBIT);
        transaction.setCard(card); transaction.setAuthorization(auth); transaction.setMerchantName(merchant); em.persist(transaction);
        em.persist(new Dispute(unique(), transaction, wallet, amount, "usd", DisputeStatus.WON, DisputeReason.fraudulent));
        return card;
    }
    @Test void financialDirectoriesPageWithinOneCompanyAndCombineExactFilters() {
        for (var a : List.of(account, account, otherCompany.getCardHolder().getAccount()))
            em.persist(new ExternalAccount(a, unique(), "Bank", "1234", "US", "usd", false));
        em.flush();
        var id = account.getId();
        checkPages(5, p -> walletRepo.findWalletsWithFilters(p, id, null, null));
        checkPages(2, p -> bankRepo.findExternalAccountsWithFilters(p, id, null, null, false));
        checkPages(4, p -> holderRepo.findCardHoldersWithFilters(p, id, null, null, null));
        checkPages(4, p -> cardRepo.findCardsWithFilters(p, id, null, null, null, null, null, null, null));
        checkPages(5, p -> transactionRepo.findTransactionsWithFilters(p, id, null, null, null, null, null, null, null, null));
        checkPages(4, p -> authorizationRepository.findAuthorizationsWithFilters(p, id, null, null, null, null, true, null));
        checkPages(4, p -> disputeRepo.findDisputesWithFilters(p, id, null, null, null, null, null, null));
        var page = PageRequest.of(0, 10);
        assertThat(cardRepo.findCardsWithFilters(page, id, otherCompany.getId(), null, null, null, null, null, null)).isEmpty();
        assertThat(cardRepo.findCardsWithFilters(page, id, deleted.getId(), null, null, "4242", null, null, null))
                .containsExactly(deleted);
        assertThat(accountTransactions.execute(1, 10, id, null, null, first.getId(), null,
                "ALPHA", null, null, null, null, null)).hasSize(1);
        assertThat(accountTransactions.execute(1, 10, id, null, null, null, null,
                "%", null, null, null, null, null)).isEmpty();
        assertThatThrownBy(() -> AdminQuery.page(0, 10, org.springframework.data.domain.Sort.unsorted()))
                .isInstanceOf(AdminQuery.InvalidQuery.class);
    }

    private void checkPages(int total, java.util.function.Function<PageRequest, org.springframework.data.domain.Page<?>> query) {
        var order = org.springframework.data.domain.Sort.by("createdAt", "id");
        var firstPage = query.apply(AdminQuery.page(1, 1, order));
        var lastPage = query.apply(AdminQuery.page(total, 1, order));
        assertThat(firstPage.getTotalElements()).isEqualTo(total);
        assertThat(lastPage.isLast()).isTrue();
        assertThat(lastPage.getContent().get(0)).isNotEqualTo(firstPage.getContent().get(0));
    }

    @Test void listsAreScopedToMemberAndCompanyAcrossAllWallets() {
        UUID a = account.getId(), m = member.getId();
        assertThat(cards.execute(a, m, 1, 20, null, null, null, null, null, null).getContent())
                .extracting(Card::getStripeCardId).containsExactlyInAnyOrder(first.getStripeCardId(), second.getStripeCardId());
        assertThat(transactions.execute(a, m, 1, 20, null, null, null, null, null, null).getContent())
                .extracting(Transaction::getAmount).containsExactlyInAnyOrder(100L, 200L, 300L);
        assertThat(authorizations.execute(a, m, 1, 20, null, null, null, null, null).getContent())
                .extracting(Authorization::getAmount).containsExactlyInAnyOrder(100L, 200L, 300L);
        assertThat(disputes.execute(a, m, 1, 20, null, null, null, null, null).getContent())
                .extracting(Dispute::getAmount).containsExactlyInAnyOrder(100L, 200L, 300L);
    }
    @Test void accountCardDirectoryIncludesAllCompanyWalletsAndMembers() {
        UUID accountId = account.getId();
        var result = accountCards.execute(accountId, null, null, 1, 20, "4242", CardStatus.active,
                "VISA", "virtual", "wallet", "asc");
        assertThat(result.getTotalElements()).isEqualTo(3);
        assertThat(result.getContent()).extracting(Card::getId)
                .containsExactly(first.getId(), second.getId(), otherMember.getId());
        assertThat(accountCards.execute(accountId, null, null, 1, 20, " TEST MEMBER ", null, null, null, null, null)
                .getTotalElements()).isEqualTo(3);
        assertThat(getCard.execute(accountId, first.getId()).getId()).isEqualTo(first.getId());
        assertThatThrownBy(() -> getCard.execute(accountId, otherCompany.getId()))
                .isInstanceOf(CardNotFoundException.class);
        assertThatThrownBy(() -> getCard.execute(accountId, deleted.getId()))
                .isInstanceOf(CardNotFoundException.class);
    }

    @Test void assignedCardDirectoryScopesCardsToTheUserAndAccount() {
        UUID userId = member.getUser().getId();
        assertThat(accountCards.executeForUser(account.getId(), userId, 1, 20, null, null, null))
                .extracting(Card::getId).containsExactlyInAnyOrder(first.getId(), second.getId());
        assertThat(accountCards.executeForUser(otherCompany.getTreasuryAccount().getAccount().getId(),
                userId, 1, 20, null, null, null))
                .extracting(Card::getId).containsExactly(otherCompany.getId());
    }

    @Test void personalTransactionsOnlyIncludeActivityOnAssignedCardsInTheRequestedAccount() {
        UUID userId = member.getUser().getId();
        var ownActivity = accountTransactions.executeForUser(account.getId(), userId, 2, 2, null,
                null, null, null, "amount", "asc");
        assertThat(ownActivity.getTotalElements()).isEqualTo(3);
        assertThat(ownActivity.getContent()).extracting(Transaction::getAmount).containsExactly(300L);
        assertThat(accountTransactions.executeForUser(otherCompany.getTreasuryAccount().getAccount().getId(),
                userId, 1, 20, null, null, null, null, null, null))
                .extracting(Transaction::getAmount).containsExactly(500L);
        assertThat(accountTransactions.executeForUser(account.getId(), userId, 1, 20, " BETA ",
                TransactionType.CARD_TRANSACTION, TransactionStatus.COMPLETED, TransactionDirection.DEBIT, null, null))
                .extracting(Transaction::getAmount).containsExactly(200L);
    }

    @Test void personalAuthorizationsOnlyIncludeActivityOnAssignedCardsInTheRequestedAccount() {
        UUID userId = member.getUser().getId();
        Authorization decline = new Authorization(unique(), first.getTreasuryAccount(), first, false, 150L,
                "usd", AuthorizationStatus.CLOSED);
        em.persist(decline);

        assertThat(authorizations.executeForUser(account.getId(), userId, 1, 20, null, null, null, null, null))
                .extracting(Authorization::getAmount).containsExactlyInAnyOrder(100L, 150L, 200L, 300L);
        assertThat(authorizations.executeForUser(account.getId(), userId, 1, 20, null, false, null, null, null))
                .extracting(Authorization::getAmount).containsExactly(150L);
        assertThat(authorizations.executeForUser(otherCompany.getTreasuryAccount().getAccount().getId(),
                userId, 1, 20, null, null, null, null, null))
                .extracting(Authorization::getAmount).containsExactly(500L);
    }

    @Test void listsOnlyAuthorizationsForTheSelectedCardWithFiltersAndPagination() {
        UUID accountId = account.getId();
        UUID cardId = first.getId();
        Wallet wallet = first.getTreasuryAccount();
        Card sameWalletCard = new Card(unique(), first.getCardHolder(), wallet, first.getUser(), "1234",
                CardStatus.active, "visa", "virtual", "usd", 2030L);
        em.persist(sameWalletCard);
        em.persist(new Authorization(unique(), wallet, sameWalletCard, true, 250L, "usd", AuthorizationStatus.CLOSED));
        Authorization declined = new Authorization(unique(), wallet, first, false, 150L, "usd", AuthorizationStatus.PENDING);
        declined.setMerchantName("Bookshop");
        em.persist(declined);

        var page = cardAuthorizations.execute(accountId, cardId, 2, 1, null, null, null, "merchantname", "asc");
        assertThat(page.getTotalElements()).isEqualTo(2);
        assertThat(page.getContent()).extracting(Authorization::getMerchantName).containsExactly("Bookshop");
        assertThat(cardAuthorizations.execute(accountId, cardId, 1, 20, " BOOK ", false,
                AuthorizationStatus.PENDING, null, null).getContent()).containsExactly(declined);
        assertThat(cardAuthorizations.execute(accountId, cardId, 1, 20, null, true,
                AuthorizationStatus.PENDING, null, null)).isEmpty();
        assertThatThrownBy(() -> cardAuthorizations.execute(accountId, otherCompany.getId(), 1, 20,
                null, null, null, null, null)).isInstanceOf(CardNotFoundException.class);
    }

    @Test void accountTransactionDirectoryIncludesBankAndHistoricalActivityWithinTheAccount() {
        UUID accountId = account.getId();
        Wallet closedWallet = deleted.getTreasuryAccount();
        closedWallet.setIsDeleted(true);
        var result = accountTransactions.executeForAccount(accountId, null, 2, 2, null, null,
                TransactionStatus.COMPLETED, TransactionDirection.DEBIT, "amount", "desc");
        assertThat(result.getTotalElements()).isEqualTo(5);
        assertThat(result.getContent()).extracting(Transaction::getAmount).containsExactly(300L, 200L);
        assertThat(accountTransactions.executeForAccount(accountId, otherCompany.getTreasuryAccount().getId(),
                1, 20, null, null, null, null, null, null)).isEmpty();

        var historical = accountTransactions.executeForAccount(accountId, closedWallet.getId(), 1, 20, " deleted ",
                TransactionType.CARD_TRANSACTION, null, null, null, null).getContent().get(0);
        historical.setAmount(Long.MIN_VALUE);
        historical.setMerchantAmount(0L);
        historical.setMerchantCurrency("jpy");
        var detail = AccountTransactionResponseDto.from(getTransaction.execute(accountId, historical.getId()));
        assertThat(detail.wallet().deleted()).isTrue();
        assertThat(detail.card().deleted()).isTrue();
        assertThat(detail.amount()).isEqualTo(Long.toString(Long.MIN_VALUE));
        assertThat(detail.merchantAmount()).isEqualTo("0");
        assertThatThrownBy(() -> getTransaction.execute(otherCompany.getTreasuryAccount().getAccount().getId(),
                historical.getId())).isInstanceOf(TransactionNotFoundException.class);

        var bank = accountTransactions.executeForAccount(accountId, null, 1, 20, null,
                TransactionType.OUTBOUND_TRANSFER, null, null, null, null).getContent().get(0);
        assertThat(AccountTransactionResponseDto.from(bank).card()).isNull();
    }

    @Test void walletCardholdersAndTheirCardsAreScopedThroughLiveCards() {
        Wallet wallet = first.getTreasuryAccount();
        CardHolder holder = first.getCardHolder();
        Card secondCard = new Card(unique(), holder, wallet, holder.getUser(), "1234", CardStatus.active,
                "visa", "virtual", "usd", 2030L);
        em.persist(secondCard);

        var holders = accountCardholders.execute(account.getId(), wallet.getId(), 1, 1, null, null, null, null);
        assertThat(holders.getTotalElements()).isEqualTo(1);
        assertThat(holders.getContent()).extracting(CardHolder::getId).containsExactly(holder.getId());
        assertThat(accountCardholders.execute(account.getId(), deleted.getTreasuryAccount().getId(),
                1, 20, null, null, null, null)).isEmpty();
        assertThat(accountCardholders.execute(account.getId(), otherCompany.getTreasuryAccount().getId(),
                1, 20, null, null, null, null)).isEmpty();

        assertThat(accountCards.execute(account.getId(), wallet.getId(), holder.getId(), 1, 20,
                null, null, null, null, null, null)).extracting(Card::getId)
                .containsExactlyInAnyOrder(first.getId(), secondCard.getId());
        assertThat(accountCards.execute(account.getId(), second.getTreasuryAccount().getId(), holder.getId(),
                1, 20, null, null, null, null, null, null)).isEmpty();
        assertThat(accountCards.execute(account.getId(), otherCompany.getTreasuryAccount().getId(),
                otherCompany.getCardHolder().getId(), 1, 20, null, null, null, null, null, null)).isEmpty();
    }
    @Test void filtersSortingPaginationAndCountsRemainScoped() {
        UUID a = account.getId(), m = member.getId();
        var result = transactions.execute(a, m, 2, 1, null, TransactionType.CARD_TRANSACTION,
                TransactionStatus.COMPLETED, TransactionDirection.DEBIT, "amount", "asc");
        assertThat(result.getTotalElements()).isEqualTo(3);
        assertThat(result.getTotalPages()).isEqualTo(3);
        assertThat(result.getContent()).extracting(Transaction::getAmount).containsExactly(200L);
        assertThat(authorizations.execute(a, m, 1, 20, " ALPHA ", true, AuthorizationStatus.CLOSED, "merchantname", "asc")
                .getContent()).extracting(Authorization::getMerchantName).containsExactly("Alpha");
        assertThat(authorizations.execute(a, m, 1, 20, null, false, null, null, null).getContent()).isEmpty();
        assertThat(cards.execute(a, m, 1, 20, null, CardStatus.active, "visa", "virtual", null, null).getTotalElements()).isEqualTo(2);
        assertThat(disputes.execute(a, m, 1, 20, null, DisputeReason.fraudulent, DisputeStatus.WON, null, null).getTotalElements()).isEqualTo(3);
        assertThat(disputes.execute(a, m, 1, 20, null, null, DisputeStatus.LOST, null, null).getContent()).isEmpty();
    }
    @Test void accountDirectorySearchesAndSortsEffectiveNamesBeforePaging() {
        assertThat(member.getEffectiveDisplayName()).isEqualTo("Test Member");
        member.setDisplayName("Zebra %");
        User secondUser = user();
        Member secondMember = new Member(account, secondUser, Role.ADMIN);
        em.persist(secondMember);
        Account otherAccount = account(secondUser);
        Member otherMembership = new Member(otherAccount, member.getUser(), Role.MEMBER);
        em.persist(otherMembership);
        em.flush();

        assertThat(directory.execute(account.getId(), 1, 1, null, null, "name", "asc"))
                .extracting(Member::getId).containsExactly(secondMember.getId());
        assertThat(directory.execute(account.getId(), 2, 1, null, null, "name", "asc"))
                .extracting(Member::getId).containsExactly(member.getId());
        assertThat(directory.execute(account.getId(), 1, 20, " ZEBRA % ", Role.MEMBER, "name", "desc"))
                .extracting(Member::getId).containsExactly(member.getId());
        assertThat(directory.execute(account.getId(), 1, 20, "Test Member", Role.MEMBER, "name", "asc"))
                .isEmpty();
        assertThat(otherMembership.getEffectiveDisplayName()).isEqualTo("Test Member");
        assertThatThrownBy(() -> getMember.execute(otherAccount.getId(), member.getId()))
                .isInstanceOf(MemberNotFoundException.class);
        member.setDisplayName(null);
        assertThat(directory.execute(account.getId(), 1, 20, "Test Member", Role.MEMBER, "name", "asc"))
                .extracting(Member::getId).containsExactly(member.getId());

        String originalId = member.getUser().getPublicId();
        assertThat(originalId).matches("test-member-[0-9]+").isNotEqualTo(secondUser.getPublicId());
        member.getUser().setFirstName("Renamed");
        em.flush();
        em.clear();
        assertThat(getMember.execute(account.getId(), member.getId()).getUser().getPublicId()).isEqualTo(originalId);
    }

    @Test void walletAuthorizationQueryCannotReturnOtherWallets() {
        var result = authorizationRepository.findWalletAuthorizationsWithFilters(first.getTreasuryAccount().getId(),
                PageRequest.of(0, 20), null, null, null);
        assertThat(result.getTotalElements()).isEqualTo(1);
        assertThat(result.getContent()).extracting(Authorization::getAmount).containsExactly(100L);
    }
}
