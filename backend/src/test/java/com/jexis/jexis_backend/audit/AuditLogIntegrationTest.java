package com.jexis.jexis_backend.audit;

import com.jexis.jexis_backend.account.application.useCases.CheckAccountResourceLimitUseCase;
import com.jexis.jexis_backend.account.application.dto.AccountResourceLimitDto;
import com.jexis.jexis_backend.account.domain.enums.AccountResource;
import com.jexis.jexis_backend.emailService.infrastructure.outbox.EmailOutboxRepository;
import com.jexis.jexis_backend.invitation.application.InvitationExpiry;
import org.springframework.jdbc.core.JdbcTemplate;
import com.jexis.jexis_backend.account.application.useCases.EditAccountUseCase;
import com.jexis.jexis_backend.audit.application.SubscriptionAudit;
import com.jexis.jexis_backend.audit.application.DisputeAudit;
import com.jexis.jexis_backend.dispute.domain.entities.Dispute;
import com.jexis.jexis_backend.dispute.domain.enums.DisputeStatus;
import com.jexis.jexis_backend.subscription.domain.entities.Subscription;
import com.jexis.jexis_backend.subscription.domain.enums.SubscriptionStatus;
import com.jexis.jexis_backend.plan.domain.entities.Plan;
import com.jexis.jexis_backend.plan.domain.entities.Price;
import com.jexis.jexis_backend.transaction.domain.entities.Transaction;
import com.jexis.jexis_backend.account.domain.entities.Account;
import com.jexis.jexis_backend.account.infrastructure.AccountRepository;
import com.jexis.jexis_backend.auth.application.dto.AuthUser;
import com.jexis.jexis_backend.auth.application.security.AuthSessionService;
import com.jexis.jexis_backend.member.application.dto.EditMemberDto;
import com.jexis.jexis_backend.member.application.useCases.EditMemberUseCase;
import com.jexis.jexis_backend.member.domain.entities.Member;
import com.jexis.jexis_backend.member.domain.enums.Role;
import com.jexis.jexis_backend.member.infrastructure.MemberRepository;
import com.jexis.jexis_backend.user.domain.entities.User;
import com.jexis.jexis_backend.stripe.application.useCases.*;
import com.jexis.jexis_backend.cardholder.domain.entities.CardHolder;
import com.jexis.jexis_backend.cardholder.domain.enums.CardHolderStatus;
import com.jexis.jexis_backend.cardholder.infrastructure.CardHolderRepository;
import com.jexis.jexis_backend.card.application.useCases.SynchronizeCardUseCase;
import com.jexis.jexis_backend.wallet.domain.entities.Wallet;
import com.jexis.jexis_backend.wallet.infrastructure.WalletRepository;
import com.stripe.model.issuing.Card;
import static org.mockito.Mockito.*;
import com.jexis.jexis_backend.user.domain.enums.UserRole;
import com.jexis.jexis_backend.user.infrastructure.UserRepository;
import java.net.URI;
import java.net.http.*;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.*;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import static org.assertj.core.api.Assertions.*;

@ActiveProfiles("test")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class AuditLogIntegrationTest {
    @Autowired EmailOutboxRepository emails;
    @Autowired JdbcTemplate jdbc;
    @Autowired InvitationExpiry expiry;
    @Autowired SubscriptionAudit billing;
    @Autowired DisputeAudit disputes;
    @Autowired EditAccountUseCase syncAccount;
    @MockitoBean RetrieveAccountByIdUseCase retrieveAccount;
    @Autowired UserRepository users;
    @Autowired AccountRepository accounts;
    @Autowired MemberRepository members;
    @Autowired AuthSessionService sessions;
    @Autowired EditMemberUseCase edit;
    @Autowired PlatformTransactionManager transactions;
    @Autowired ObjectMapper json;
    @MockitoBean CheckAccountResourceLimitUseCase limits;
    @MockitoBean CreateTreasuryAccount createWallet;
    @MockitoBean UpdateStripeWalletUseCase updateWallet;
    @MockitoBean CloseStripeWalletUseCase closeWallet;
    @Autowired WalletRepository wallets;
    @Autowired CardHolderRepository holders;
    @MockitoBean CreateStripeCardUseCase issue;
    @MockitoBean UpdateStripeCardHolderUseCase updateHolder;
    @MockitoBean UpdateStripeCardUseCase updateCard;
    @Autowired SynchronizeCardUseCase syncCard;
    @MockitoBean(answers = org.mockito.Answers.RETURNS_DEEP_STUBS) com.stripe.StripeClient stripeClient;
    @Value("${local.server.port}") int port;
    User owner;
    Account account;
    String token, path;

    private User user(String name) {
        String key = UUID.randomUUID().toString();
        return users.saveAndFlush(new User(name, "Test", key + "@example.com", null,
                "unused-hash", null, List.of(UserRole.USER)));
    }

    private String login(User user) {
        return sessions.create(user.getId()).getAccessToken();
    }

    @BeforeEach void setup() {
        owner = user("Alex");
        token = login(owner);
        account = accounts.saveAndFlush(new Account(owner.getEmail(), "acct_" + UUID.randomUUID(), owner));
        var member = new Member(account, owner, Role.OWNER);
        member.setDisplayName("Alex Lee");
        members.saveAndFlush(member);
        path = "/accounts/" + account.getId();
        when(limits.execute(account.getId(), AccountResource.MEMBERS, 1))
                .thenReturn(new AccountResourceLimitDto(true, 1, 3L, 2, 1, null));
    }

    private HttpResponse<String> send(String actor, String method, String url, String data) throws Exception {
        var request = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api" + url))
                .header("Cookie", "access_token=" + actor).header("Content-Type", "application/json")
                .method(method, data == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(data));
        return HttpClient.newHttpClient().send(request.build(), HttpResponse.BodyHandlers.ofString());
    }

    private JsonNode history(String params) throws Exception {
        var response = send(token, "GET", path + "/audit-logs" + params, null);
        assertThat(response.statusCode()).as(response.body()).isEqualTo(200);
        return json.readTree(response.body());
    }

    private Card stripeCard(String last4) {
        var card = new Card();
        card.setId("ic_" + UUID.randomUUID());
        card.setCurrency("usd");
        card.setBrand("Visa");
        card.setType("virtual");
        card.setExpYear(2030L);
        card.setStatus("active");
        card.setLast4(last4);
        return card;
    }

    private CardHolder holder() {
        return holders.saveAndFlush(new CardHolder("ich_" + UUID.randomUUID(), account, owner,
                "Alex", "Private address", "City", "State", "US", "12345", CardHolderStatus.active));
    }

    @Test void recordsCompanyFieldMarkersOnceWithoutContactValues() throws Exception {
        var stripe = mock(com.stripe.model.Account.class, RETURNS_DEEP_STUBS);
        when(retrieveAccount.execute(account.getConnectAccountId())).thenReturn(stripe);
        when(stripe.getId()).thenReturn(account.getConnectAccountId());
        when(stripe.getBusinessType()).thenReturn("company");
        when(stripe.getCompany().getAddress().getCity()).thenReturn("Private city");
        when(stripe.getCompany().getPhone()).thenReturn("Private phone");
        when(stripe.getEmail()).thenReturn("private@example.com");
        syncAccount.execute(account.getConnectAccountId());
        syncAccount.execute(account.getConnectAccountId());
        var events = history("?action=ACCOUNT_UPDATED").get("items");
        assertThat(events.size()).isOne();
        assertThat(events.at("/0/changes/address/after").asString()).isEqualTo("UPDATED");
        assertThat(events.toString()).contains("phone", "email").doesNotContain("Private", "@example.com");
    }

    @Test void recordsOnlyChangedSubscriptionAndDisputeValues() throws Exception {
        var admin = members.saveAndFlush(new Member(account, user("Manager"), Role.ADMIN));
        var plan = new Plan();
        plan.setName("Pro");
        var price = new Price();
        price.setId(UUID.randomUUID());
        var subscription = new Subscription(owner, account, plan, price, "sub_private",
                SubscriptionStatus.ACTIVE, null, null, false);
        subscription.setId(UUID.randomUUID());
        var purchase = mock(Transaction.class);
        when(purchase.getId()).thenReturn(UUID.randomUUID());
        var dispute = new Dispute("dp_private", purchase, new Wallet("Travel", "fa_test", account),
                4500L, "usd", DisputeStatus.WON, null);
        new TransactionTemplate(transactions).executeWithoutResult(tx -> {
            var before = billing.snapshot(subscription);
            subscription.setStripePaymentMethodId("pm_private");
            subscription.setStatus(SubscriptionStatus.PAUSED);
            billing.changed(subscription, before, true);
            billing.changed(subscription, billing.snapshot(subscription), true);
            disputes.updated(dispute, DisputeStatus.UNDER_REVIEW, 4500L, null);
            disputes.updated(dispute, DisputeStatus.WON, 4500L, null);
        });
        assertThat(inbox(login(admin.getUser()), "").toString()).contains("DISPUTE_UPDATED").doesNotContain("PAUSED");
        assertThat(inbox(token, "/unread-count").get("count").asInt()).isEqualTo(2);
        var events = history("").get("items");
        assertThat(events.size()).isEqualTo(2);
        assertThat(events.toString()).contains("WON", "UNDER_REVIEW", "PAUSED", "paymentMethod")
                .doesNotContain("_private");
    }

    @Test void protectsCardholderAddressesAndInvitationTokens() throws Exception {
        var holder = holder();
        var url = path + "/card-holders/";
        var invitation = send(token, "POST", url + "invitations/" + owner.getId(), null);
        assertThat(invitation.statusCode()).isEqualTo(200);
        for (int i = 0; i < 2; i++) {
            var response = send(token, "PATCH", url + holder.getId() + "/edit", """
                    {"billingAddress":{"line1":"New private address"},"status":"inactive"}
                    """);
            assertThat(response.statusCode()).as(response.body()).isEqualTo(200);
        }
        var events = history("").get("items");
        assertThat(events.size()).isEqualTo(2);
        assertThat(events.at("/0/changes/billingAddress/after").asString()).isEqualTo("UPDATED");
        assertThat(events.at("/0/changes/status/after").asString()).isEqualTo("inactive");
        assertThat(events.at("/1/action").asString()).isEqualTo("CARDHOLDER_INVITED");
        assertThat(events.toString()).doesNotContain("Private address", "New private address",
                json.readTree(invitation.body()).get("token").asString());
    }

    @Test void recordsCardControlsAndBothReplacementCommitsWithoutLoggingRetries() throws Exception {
        var wallet = wallets.saveAndFlush(new Wallet("Travel", "fa_" + UUID.randomUUID(), account));
        var holder = holder();
        var original = stripeCard("1234");
        when(issue.execute(anyString(), anyString(), anyString(), anyString())).thenReturn(original);
        var created = send(token, "POST", "/cards/create", """
                {"accountId":"%s","cardHolderId":"%s","walletId":"%s"}
                """.formatted(account.getId(), holder.getId(), wallet.getId()));
        assertThat(created.statusCode()).as(created.body()).isEqualTo(200);
        var url = "/cards/" + json.readTree(created.body()).get("id").asString();
        for (int i = 0; i < 2; i++) {
            var edited = send(token, "PATCH", url + "/edit", """
                    {"status":"inactive","spendingLimits":[{"interval":"daily","amount":4500}]}
                    """);
            assertThat(edited.statusCode()).as(edited.body()).isEqualTo(200);
        }
        var events = history("?resourceType=CARD").get("items");
        assertThat(events.size()).isEqualTo(3);
        assertThat(events.at("/0/changes/limit.daily/after").asString()).isEqualTo("4500");
        assertThat(events.at("/1/action").asString()).isEqualTo("CARD_FROZEN");
        assertThat(events.at("/2/action").asString()).isEqualTo("CARD_ISSUED");
        assertThat(events.toString()).contains("•• 1234").doesNotContain("Private address", original.getId());

        when(stripeClient.v1().issuing().cards().retrieve(eq(original.getId()), any(com.stripe.net.RequestOptions.class)))
                .thenReturn(original);
        assertThatThrownBy(() -> syncCard.execute("wrong", original.getId())).isInstanceOf(IllegalStateException.class);
        syncCard.execute(account.getConnectAccountId(), original.getId());
        syncCard.execute(account.getConnectAccountId(), original.getId());
        var unfreeze = history("?action=CARD_UNFROZEN").get("items");
        assertThat(unfreeze.size()).isOne();
        assertThat(unfreeze.at("/0/actorType").asString()).isEqualTo("STRIPE");
        assertThat(unfreeze.at("/0/actorId").isNull()).isTrue();

        when(issue.execute(anyString(), anyString(), anyString(), anyString(), anyString(), any(), anyString()))
                .thenThrow(new IllegalStateException("Temporary failure")).thenReturn(stripeCard("9876"));
        String body = "{\"replacementReason\":\"lost\"}";
        assertThat(send(token, "POST", url + "/replace", body).statusCode()).isEqualTo(500);
        assertThat(history("").at("/items/0/action").asString()).isEqualTo("CARD_REPLACEMENT_STARTED");
        for (int i = 0; i < 2; i++) {
            assertThat(send(token, "POST", url + "/replace", body).statusCode()).isEqualTo(200);
        }
        events = history("").get("items");
        assertThat(events.size()).isEqualTo(6);
        assertThat(events.at("/0/action").asString()).isEqualTo("CARD_REPLACED");
        assertThat(events.at("/0/changes/card/after").asString()).contains("9876");
    }

    @Test void recordsOnlyCommittedWalletTransitions() throws Exception {
        var stripe = new com.stripe.model.treasury.FinancialAccount();
        stripe.setId("fa_" + UUID.randomUUID());
        when(createWallet.execute(account.getConnectAccountId(), "Travel")).thenReturn(stripe);
        var created = send(token, "POST", "/wallets/create-treasury-account", """
                {"accountId":"%s","name":"Travel"}
                """.formatted(account.getId()));
        assertThat(created.statusCode()).as(created.body()).isEqualTo(200);
        var id = json.readTree(created.body()).get("id").asString();
        var url = path + "/wallets/" + id;
        for (int i = 0; i < 2; i++) {
            assertThat(send(token, "PATCH", url + "/edit", """
                    {"name":"Trips"}
                    """).statusCode()).isEqualTo(200);
        }
        verify(updateWallet).execute(eq(account.getConnectAccountId()), eq(stripe.getId()), any());
        doThrow(new IllegalStateException("Rejected")).doNothing()
                .when(closeWallet).execute(account.getConnectAccountId(), stripe.getId());
        assertThat(send(token, "POST", url + "/close", null).statusCode()).isEqualTo(500);
        assertThat(history("").get("totalItems").asInt()).isEqualTo(2);
        assertThat(send(token, "POST", url + "/close", null).statusCode()).isEqualTo(200);
        var events = history("?resourceType=WALLET&resourceId=" + id).get("items");
        assertThat(events.size()).isEqualTo(3);
        assertThat(events.at("/0/action").asString()).isEqualTo("WALLET_CLOSED");
        assertThat(events.at("/1/changes/name/before").asString()).isEqualTo("Travel");
        assertThat(events.at("/1/changes/name/after").asString()).isEqualTo("Trips");
        assertThat(events.at("/2/action").asString()).isEqualTo("WALLET_CREATED");
        assertThat(events.toString()).doesNotContain(stripe.getId());
    }

    private String invite(User recipient, String role) throws Exception {
        var response = send(token, "POST", path + "/invitations",
                json.writeValueAsString(java.util.Map.of("email", recipient.getEmail().toUpperCase(), "role", role)));
        assertThat(response.statusCode()).as(response.body()).isEqualTo(200);
        return "/me/invitations/" + json.readTree(response.body()).get("id").asString();
    }

    @Test void invitationCanPrecedeSignupAndIsScopedToItsCompany() throws Exception {
        String email = UUID.randomUUID() + "@example.com";
        String payload = json.writeValueAsString(java.util.Map.of("email", email, "role", "MEMBER"));
        var created = send(token, "POST", path + "/invitations", payload);
        assertThat(created.statusCode()).as(created.body()).isEqualTo(200);
        assertThat(users.findByEmail(email)).isEmpty();
        var id = json.readTree(created.body()).get("id").asString();
        var other = accounts.saveAndFlush(new Account(owner.getEmail(), "acct_" + UUID.randomUUID(), owner));
        members.saveAndFlush(new Member(other, owner, Role.OWNER));
        var otherPath = "/accounts/" + other.getId() + "/invitations";
        assertThat(send(token, "POST", otherPath + "/" + id + "/revoke", null).statusCode()).isEqualTo(404);
        assertThat(send(token, "POST", otherPath, payload).statusCode()).isEqualTo(200);
        var target = new User("Sam", "Test", email, null, "unused-hash", null, List.of(UserRole.USER));
        target.setIsActivated(true);
        var recipient = login(users.saveAndFlush(target));
        assertThat(json.readTree(send(recipient, "GET", "/me/invitations", null).body()).size()).isEqualTo(2);
        assertThat(send(recipient, "POST", "/me/invitations/" + id + "/accept", null).statusCode()).isEqualTo(200);
        assertThat(members.countByAccountId(other.getId())).isOne();
        assertThat(send(recipient, "GET", path + "/invitations", null).statusCode()).isEqualTo(403);
        assertThat(send(token, "POST", path + "/invitations", payload).body()).contains("MEMBER_EXISTS");
    }

    @Test void parallelAcceptsCreateOnlyOneMembership() throws Exception {
        var target = user("Sam");
        target.setIsActivated(true);
        users.saveAndFlush(target);
        var recipient = login(target);
        var accept = invite(target, "MEMBER") + "/accept";
        var start = new java.util.concurrent.CyclicBarrier(2);
        var pool = java.util.concurrent.Executors.newFixedThreadPool(2);
        try {
            java.util.concurrent.Callable<Integer> task = () -> {
                start.await(5, java.util.concurrent.TimeUnit.SECONDS);
                return send(recipient, "POST", accept, null).statusCode();
            };
            var first = pool.submit(task);
            var second = pool.submit(task);
            assertThat(List.of(first.get(15, java.util.concurrent.TimeUnit.SECONDS),
                    second.get(15, java.util.concurrent.TimeUnit.SECONDS))).containsExactlyInAnyOrder(200, 409);
            assertThat(members.countByAccountId(account.getId())).isEqualTo(2);
            assertThat(history("?action=MEMBER_ADDED").get("totalItems").asInt()).isOne();
        } finally {
            pool.shutdownNow();
        }
    }

    @Test void invitationsRequireVerifiedRecipientAndCreateOneMembershipAndOneNotification() throws Exception {
        var target = user("Sam");
        var review = invite(target, "ADMIN");
        var recipient = login(target);
        assertThat(emails.findAll()).anySatisfy(mail -> {
            assertThat(mail.getRecipient()).isEqualTo(target.getEmail());
            assertThat(mail.getBody()).contains("Alex Lee", "administrator", review.substring(3));
        });
        assertThat(send(recipient, "GET", review, null).statusCode()).isEqualTo(403);
        assertThat(send(recipient, "POST", review + "/accept", null).statusCode()).isEqualTo(403);
        var stranger = user("Other");
        stranger.setIsActivated(true);
        users.saveAndFlush(stranger);
        assertThat(send(login(stranger), "POST", review + "/accept", null).statusCode()).isEqualTo(404);
        target.setIsActivated(true);
        users.saveAndFlush(target);
        assertThat(send(recipient, "GET", "/me/invitations", null).body()).contains("PENDING", "Alex Lee");
        assertThat(send(recipient, "GET", review, null).statusCode()).isEqualTo(200);
        assertThat(send(token, "POST", path + "/invitations",
                "{\"email\":\"" + target.getEmail() + "\",\"role\":\"MEMBER\"}").statusCode()).isEqualTo(409);
        assertThat(members.countByAccountId(account.getId())).isOne();
        assertThat(send(recipient, "POST", review + "/accept", null).statusCode()).isEqualTo(200);
        assertThat(send(recipient, "POST", review + "/decline", null).statusCode()).isEqualTo(409);
        assertThat(send(recipient, "GET", "/me/invitations", null).body()).isEqualTo("[]");
        var member = members.findByAccountIdAndUserId(account.getId(), target.getId()).orElseThrow();
        assertThat(member.getRole()).isEqualTo(Role.ADMIN);
        assertThat(send(token, "GET", path + "/invitations", null).body()).contains(member.getId().toString(), "ACCEPTED");
        assertThat(history("").get("totalItems").asInt()).isEqualTo(3);
        assertThat(inbox(token, "/unread-count").get("count").asInt()).isOne();
    }

    @Test void invitationPermissionsRevocationExpiryAndResend() throws Exception {
        var admin = user("Admin");
        members.saveAndFlush(new Member(account, admin, Role.ADMIN));
        String adminToken = login(admin);
        String collection = path + "/invitations";
        assertThat(send(adminToken, "POST", collection, "{\"email\":\"new@example.org\",\"role\":\"ADMIN\"}").statusCode()).isEqualTo(403);
        assertThat(send(token, "POST", collection, "{\"email\":\"new@example.org\",\"role\":\"OWNER\"}").statusCode()).isEqualTo(400);
        assertThat(send(token, "POST", "/members/add", "{}").statusCode()).isEqualTo(404);
        var target = user("New");
        target.setIsActivated(true);
        users.saveAndFlush(target);
        var recipient = login(target);
        var review = invite(target, "ADMIN");
        var url = path + review.substring(3);
        assertThat(send(adminToken, "POST", url + "/revoke", null).statusCode()).isEqualTo(403);
        assertThat(send(token, "POST", url + "/resend", null).statusCode()).isEqualTo(429);
        jdbc.update("update member_invitations set last_sent_at = ? where email = ?",
                java.sql.Timestamp.from(java.time.Instant.now().minusSeconds(120)), target.getEmail());
        assertThat(send(token, "POST", url + "/resend", null).body()).contains("\"sendCount\":2");
        assertThat(send(token, "POST", url + "/revoke", null).statusCode()).isEqualTo(200);
        assertThat(send(recipient, "POST", review + "/accept", null).statusCode()).isEqualTo(409);
        var next = invite(target, "MEMBER");
        jdbc.update("update member_invitations set expires_at = ? where email = ?",
                java.sql.Timestamp.from(java.time.Instant.now().minusSeconds(1)), target.getEmail());
        assertThat(send(recipient, "POST", next + "/accept", null).statusCode()).isEqualTo(409);
        expiry.expireDue();
        assertThat(history("?action=MEMBER_INVITATION_EXPIRED").get("totalItems").asInt()).isOne();
        assertThat(send(recipient, "POST", invite(target, "MEMBER") + "/decline", null).body()).contains("DECLINED");
        assertThat(members.countByAccountId(account.getId())).isEqualTo(2);
    }

    @Test void capacityDenialPreservesPendingInvitationAndNotifiesOnce() throws Exception {
        var target = user("Sam");
        target.setIsActivated(true);
        users.saveAndFlush(target);
        var review = invite(target, "MEMBER");
        var recipient = login(target);
        when(limits.execute(account.getId(), AccountResource.MEMBERS, 1))
                .thenReturn(new AccountResourceLimitDto(false, 1, 1L, 0, 1, "LIMIT_EXCEEDED"));
        for (int i = 0; i < 2; i++)
            assertThat(send(recipient, "POST", review + "/accept", null).body()).contains("INVITATION_CAPACITY");
        assertThat(send(recipient, "GET", review, null).body()).contains("PENDING");
        assertThat(members.countByAccountId(account.getId())).isOne();
        assertThat(inbox(token, "/unread-count").get("count").asInt()).isOne();
    }

    @Test void tracksChangesWithoutDuplicatesAndRetainsHistoricalNamesAfterRemoval() throws Exception {
        var target = user("Sam");
        var invite = invite(target, "MEMBER");
        target.setIsActivated(true);
        users.saveAndFlush(target);
        var added = send(login(target), "POST", invite + "/accept", null);
        assertThat(added.statusCode()).as(added.body()).isEqualTo(200);
        var memberId = members.findByAccountIdAndUserId(account.getId(), target.getId()).orElseThrow().getId();
        var url = path + "/members/" + memberId;
        for (int i = 0; i < 2; i++) {
            assertThat(send(token, "PATCH", url + "/edit", "{\"role\":\"ADMIN\"}").statusCode()).isEqualTo(200);
            assertThat(send(token, "PUT", url + "/display-name", "{\"displayName\":\" Sam_1 \"}").statusCode()).isEqualTo(200);
        }
        assertThat(send(login(target), "POST", url + "/remove", null).statusCode()).isEqualTo(200);
        var history = history("?resourceType=MEMBER");
        assertThat(history.get("totalItems").asInt()).isEqualTo(4);
        var items = history.get("items");
        assertThat(items.toString()).doesNotContain("@example.com", "unused-hash", "access_token");
        assertThat(items.get(0).get("actorName").asString()).isEqualTo("Sam_1");
        assertThat(items.get(0).get("action").asString()).isEqualTo("MEMBER_REMOVED");
        assertThat(items.get(0).at("/changes/role/after").isNull()).isTrue();
        assertThat(items.get(1).at("/changes/displayName/after").asString()).isEqualTo("Sam_1");
        assertThat(items.get(2).get("actorName").asString()).isEqualTo("Alex Lee");
        assertThat(items.get(2).get("resourceName").asString()).isEqualTo("Sam Test");
        assertThat(items.get(2).at("/changes/role/before").asString()).isEqualTo("MEMBER");
        assertThat(items.get(2).at("/changes/role/after").asString()).isEqualTo("ADMIN");
        assertThat(items.get(3).get("action").asString()).isEqualTo("MEMBER_ADDED");
        assertThat(history("?actorId=" + owner.getId() + "&resourceId=" + memberId +
                "&actor=alex&action=MEMBER_ROLE_CHANGED&resourceType=MEMBER").get("totalItems").asInt()).isOne();
        assertThat(history("?search=_").get("totalItems").asInt()).isOne();
        assertThat(history("?resourceType=MEMBER&pageSize=1&page=2&sortDirection=asc").at("/items/0/id")).isEqualTo(items.get(2).get("id"));
        var boundary = items.get(2).get("createdAt").asString();
        assertThat(history("?resourceType=MEMBER&to=" + boundary).get("totalItems").asInt()).isOne();
        assertThat(history("?from=" + boundary).get("totalItems").asInt()).isEqualTo(3);
    }

    @Test void onlyManagersOfThisCompanyCanReadAndFilterItsHistory() throws Exception {
        var admin = user("Admin");
        var member = user("Member");
        members.saveAndFlush(new Member(account, admin, Role.ADMIN));
        members.saveAndFlush(new Member(account, member, Role.MEMBER));
        var other = accounts.saveAndFlush(new Account(owner.getEmail(), "acct_" + UUID.randomUUID(), owner));
        var otherOwner = members.saveAndFlush(new Member(other, owner, Role.OWNER));
        var otherPath = "/accounts/" + other.getId();
        assertThat(send(token, "PUT", otherPath + "/members/" + otherOwner.getId() + "/display-name",
                "{\"displayName\":\"Private\"}").statusCode()).isEqualTo(200);
        var renamed = send(token, "GET", otherPath + "/audit-logs", null);
        assertThat(renamed.statusCode()).isEqualTo(200);
        var event = json.readTree(renamed.body()).at("/items/0");
        assertThat(event.get("actorName").asString()).isEqualTo("Alex Test");
        assertThat(event.get("resourceName").asString()).isEqualTo("Alex Test");
        assertThat(event.at("/changes/displayName/after").asString()).isEqualTo("Private");
        assertThat(history("?actorId=" + owner.getId()).get("totalItems").asInt()).isZero();
        var adminToken = login(admin);
        assertThat(send(adminToken, "GET", path + "/audit-logs", null).statusCode()).isEqualTo(200);
        assertThat(send(adminToken, "GET", otherPath + "/audit-logs", null).statusCode()).isEqualTo(403);
        assertThat(send(login(member), "GET", path + "/audit-logs", null).statusCode()).isEqualTo(403);
        for (var invalid : List.of("pageSize=101", "page=0", "action=INVALID", "from=bad",
                "from=2026-03-01T00:00:00Z&to=2026-01-01T00:00:00Z")) {
            assertThat(send(token, "GET", path + "/audit-logs?" + invalid, null).statusCode()).as(invalid).isEqualTo(400);
        }
    }

    private JsonNode inbox(String actor, String suffix) throws Exception {
        var response = send(actor, "GET", path + "/notifications" + suffix, null);
        assertThat(response.statusCode()).as(response.body()).isEqualTo(200);
        return json.readTree(response.body());
    }

    @Test void personalInboxIsScopedFilteredAndRevokedWithMembership() throws Exception {
        var admin = members.saveAndFlush(new Member(account, user("Manager"), Role.ADMIN));
        var target = members.saveAndFlush(new Member(account, user("Jamie"), Role.MEMBER));
        var adminToken = login(admin.getUser());
        var personalToken = login(target.getUser());
        var url = path + "/members/" + target.getId();
        for (String name : List.of("Jamie_1", "Jamie_2", "Jamie_2")) {
            assertThat(send(token, "PUT", url + "/display-name",
                    "{\"displayName\":\"" + name + "\"}").statusCode()).isEqualTo(200);
        }
        assertThat(inbox(token, "/unread-count").get("count").asInt()).isZero();
        assertThat(inbox(adminToken, "/unread-count").get("count").asInt()).isEqualTo(2);
        var page = inbox(personalToken, "?unread=true&pageSize=1&resourceType=MEMBER&search=alex");
        assertThat(page.get("totalPages").asInt()).isEqualTo(2);
        assertThat(page.at("/items/0/event/changes/displayName/after").asString()).isEqualTo("Jamie_2");
        assertThat(page.toString()).doesNotContain(owner.getId().toString(), target.getId().toString());
        var id = page.at("/items/0/id").asString();
        var mark = path + "/notifications/" + id + "/read";
        assertThat(send(adminToken, "PATCH", mark, null).statusCode()).isEqualTo(404);
        var other = accounts.saveAndFlush(new Account(owner.getEmail(), "acct_" + UUID.randomUUID(), owner));
        members.saveAndFlush(new Member(other, target.getUser(), Role.MEMBER));
        assertThat(send(personalToken, "PATCH", "/accounts/" + other.getId() + "/notifications/" + id + "/read",
                null).statusCode()).isEqualTo(404);
        for (int i = 0; i < 2; i++) assertThat(send(personalToken, "PATCH", mark, null).statusCode()).isEqualTo(204);
        assertThat(inbox(personalToken, "?unread=false").get("totalItems").asInt()).isOne();
        assertThat(send(personalToken, "PATCH", path + "/notifications/read-all", null).statusCode()).isEqualTo(204);
        assertThat(inbox(personalToken, "/unread-count").get("count").asInt()).isZero();
        assertThat(inbox(adminToken, "/unread-count").get("count").asInt()).isEqualTo(2);
        assertThat(send(token, "PATCH", path + "/members/" + admin.getId() + "/edit",
                "{\"role\":\"MEMBER\"}").statusCode()).isEqualTo(200);
        assertThat(inbox(adminToken, "/unread-count").get("count").asInt()).isOne();
        assertThat(inbox(adminToken, "").at("/items/0/event/action").asString()).isEqualTo("MEMBER_ROLE_CHANGED");
        assertThat(send(token, "POST", url + "/remove", null).statusCode()).isEqualTo(200);
        assertThat(send(personalToken, "GET", path + "/notifications", null).statusCode()).isEqualTo(403);
        assertThat(send(personalToken, "PATCH", mark, null).statusCode()).isEqualTo(403);
        members.saveAndFlush(new Member(account, target.getUser(), Role.MEMBER));
        assertThat(inbox(personalToken, "").get("totalItems").asInt()).isZero();
        assertThat(send(token, "GET", path + "/notifications?pageSize=101", null).statusCode()).isEqualTo(400);
    }

    @Test void onlyCardOwnerAndManagersReceiveCardActivity() throws Exception {
        var user = user("Cardholder");
        var other = user("Other");
        members.saveAndFlush(new Member(account, user, Role.MEMBER));
        members.saveAndFlush(new Member(account, other, Role.MEMBER));
        var holder = holders.saveAndFlush(new CardHolder("ich_" + UUID.randomUUID(), account, user,
                "Jamie", "Private address", "City", "State", "US", "12345", CardHolderStatus.active));
        var wallet = wallets.saveAndFlush(new Wallet("Confidential", "fa_" + UUID.randomUUID(), account));
        when(issue.execute(anyString(), anyString(), anyString(), anyString())).thenReturn(stripeCard("4567"));
        var created = send(token, "POST", "/cards/create", """
                {"accountId":"%s","cardHolderId":"%s","walletId":"%s"}
                """.formatted(account.getId(), holder.getId(), wallet.getId()));
        assertThat(created.statusCode()).as(created.body()).isEqualTo(200);
        assertThat(inbox(login(user), "").toString()).contains("CARD_ISSUED", "4567")
                .doesNotContain("Confidential", "Private address", owner.getId().toString());
        assertThat(inbox(login(other), "").get("totalItems").asInt()).isZero();
    }

    @Test void rollbackDiscardsBothTheMemberChangeAndItsAuditEntry() throws Exception {
        var member = members.saveAndFlush(new Member(account, user("Sam"), Role.MEMBER));
        var actor = new AuthUser(owner.getId(), "Alex", owner.getEmail(), true, List.of());
        try {
            SecurityContextHolder.getContext().setAuthentication(
                    new UsernamePasswordAuthenticationToken(actor, null, List.of()));
            new TransactionTemplate(transactions).executeWithoutResult(status -> {
                edit.execute(account.getId(), member.getId(), new EditMemberDto(Role.ADMIN));
                members.flush();
                status.setRollbackOnly();
            });
        } finally {
            SecurityContextHolder.clearContext();
        }
        assertThat(members.findById(member.getId()).orElseThrow().getRole()).isEqualTo(Role.MEMBER);
        assertThat(history("").get("totalItems").asInt()).isZero();
        assertThat(inbox(login(member.getUser()), "/unread-count").get("count").asInt()).isZero();
    }
}
