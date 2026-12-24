package com.jexis.jexis_backend.admin;

import static com.jexis.jexis_backend.admin.AdminPermission.*;

import com.jexis.jexis_backend.account.domain.entities.Account;
import com.jexis.jexis_backend.account.infrastructure.AccountRepository;
import com.jexis.jexis_backend.auth.application.dto.AuthUser;
import com.jexis.jexis_backend.common.dtoHelpers.DtoHelper;
import com.jexis.jexis_backend.invitation.domain.MemberInvitation;
import com.jexis.jexis_backend.invitation.infrastructure.InvitationRepository;
import com.jexis.jexis_backend.invoice.infrastructure.InvoiceRepository;
import com.jexis.jexis_backend.member.infrastructure.MemberRepository;
import com.jexis.jexis_backend.subscription.infrastructure.SubscriptionRepository;
import com.jexis.jexis_backend.user.domain.entities.User;
import com.jexis.jexis_backend.user.infrastructure.UserRepository;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequiredArgsConstructor
public class AdminSearchController {
    private final AdminAuthorization authorization;
    private final UserRepository users;
    private final AccountRepository accounts;
    private final MemberRepository members;
    private final InvitationRepository invitations;
    private final SubscriptionRepository subscriptions;
    private final InvoiceRepository invoices;

    public enum Type { USER, ACCOUNT, MEMBER, INVITATION, SUBSCRIPTION, INVOICE }
    public record Hit(Type type, UUID id, UUID accountId, String label, String email) {}

    private Hit user(User user) {
        return new Hit(Type.USER, user.getId(), null, user.getFirstName() + " " + user.getLastName()
                + " · " + user.getPublicId(), DtoHelper.maskedEmail(user.getEmail()));
    }

    private Hit account(Account account) {
        String name = ((account.getFirstName() == null ? "" : account.getFirstName()) + " "
                + (account.getLastName() == null ? "" : account.getLastName())).strip();
        return new Hit(Type.ACCOUNT, account.getId(), account.getId(),
                name.isEmpty() ? account.getConnectAccountId() : name, DtoHelper.maskedEmail(account.getEmail()));
    }

    private Hit invitation(MemberInvitation invitation) {
        return new Hit(Type.INVITATION, invitation.getId(), invitation.getAccount().getId(),
                null, DtoHelper.maskedEmail(invitation.getEmail()));
    }

    @GetMapping("/admin/search")
    @PreAuthorize("@adminAuthorization.has('CONSOLE_ACCESS')")
    public List<Hit> search(@AuthenticationPrincipal AuthUser actor,
            @RequestHeader(value = "X-Jexis-Search", required = false) String encoded) {
        String term = AdminQuery.search(encoded, null);
        if (term == null || term.length() < 2) throw new AdminQuery.InvalidQuery();
        var grants = authorization.resolve(actor);
        var hits = new ArrayList<Hit>();
        boolean people = grants.contains(USERS_READ);
        boolean companies = grants.contains(COMPANIES_READ);
        UUID id = parseId(term);
        if (id != null) {
            if (people) users.findById(id).map(this::user).ifPresent(hits::add);
            if (companies) accounts.findById(id).map(this::account).ifPresent(hits::add);
            if (companies && grants.contains(MEMBERS_READ)) {
                members.findById(id).ifPresent(m -> hits.add(new Hit(Type.MEMBER, id, m.getAccount().getId(),
                        m.getEffectiveDisplayName(), DtoHelper.maskedEmail(m.getUser().getEmail()))));
                invitations.findById(id).map(this::invitation).ifPresent(hits::add);
            }
        } else if (term.startsWith("acct_")) {
            if (companies) accounts.findByConnectAccountId(term).map(this::account).ifPresent(hits::add);
        } else if (term.startsWith("cus_")) {
            if (people) users.findByStripeCustomerId(term).map(this::user).ifPresent(hits::add);
        } else if (!term.startsWith("sub_") && !term.startsWith("in_")) {
            var page = PageRequest.of(0, 5, Sort.by(Sort.Direction.DESC, "createdAt", "id"));
            String literal = AdminQuery.literal(term);
            if (people) users.findUsersWithFilters(page, literal, null, null).map(this::user).forEach(hits::add);
            if (companies) accounts.searchAll(literal, null, page).map(this::account).forEach(hits::add);
        }
        if (companies && grants.contains(MEMBERS_READ) && term.contains("@")) {
            invitations.findTop5ByEmailOrderByCreatedAtDescIdDesc(term.toLowerCase(Locale.ROOT)).stream()
                    .map(this::invitation).forEach(hits::add);
        }
        if (companies && grants.contains(SUBSCRIPTIONS_READ) && (id != null || term.startsWith("sub_"))) {
            var match = id == null ? subscriptions.findByStripeSubscriptionId(term) : subscriptions.findById(id);
            match.ifPresent(s -> hits.add(new Hit(Type.SUBSCRIPTION, s.getId(), s.getAccount().getId(),
                    s.getPlan().getName(), null)));
        }
        if (companies && grants.contains(INVOICES_READ) && (id != null || term.startsWith("in_"))) {
            var match = id == null ? invoices.findByStripeInvoiceId(term) : invoices.findById(id);
            match.ifPresent(i -> hits.add(new Hit(Type.INVOICE, i.getId(), i.getSubscription().getAccount().getId(),
                    i.getInvoiceNumber(), null)));
        }
        return hits;
    }

    private UUID parseId(String term) {
        try {
            return term.length() == 36 ? UUID.fromString(term) : null;
        } catch (IllegalArgumentException ex) {
            return null;
        }
    }
}
