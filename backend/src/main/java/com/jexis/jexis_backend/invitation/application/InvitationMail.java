package com.jexis.jexis_backend.invitation.application;

import com.jexis.jexis_backend.common.ratelimit.RateLimitService;
import com.jexis.jexis_backend.emailService.infrastructure.messaging.EmailProducer;
import com.jexis.jexis_backend.emailService.infrastructure.messaging.EmailTask;
import com.jexis.jexis_backend.invitation.domain.MemberInvitation;
import com.jexis.jexis_backend.member.domain.enums.Role;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.i18n.LocaleContextHolder;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class InvitationMail {
    private final EmailProducer emails;
    private final RateLimitService limits;

    @Value("${application.origin}")
    private String origin;

    public void enqueue(MemberInvitation invitation) {
        String company = invitation.getAccount().getId().toString();
        limits.check("invitation-account", company);
        limits.check("invitation-recipient", company + ":" + invitation.getEmail());
        boolean polish = "pl".equals(LocaleContextHolder.getLocale().getLanguage());
        boolean admin = invitation.getRole() == Role.ADMIN;
        String link = origin.replaceFirst("/+$", "") + "/invitations/" + invitation.getId();
        String sender = singleLine(invitation.getInviterName());
        String name = singleLine(invitation.companyName());
        String body = polish ? """
                %s zaprasza Cię do firmy %s w Jexis. Rola: %s.

                Zaloguj się lub utwórz konto, używając tego adresu e-mail.
                Sprawdź zaproszenie i zdecyduj, czy je przyjąć:
                %s

                Zaproszenie jest ważne przez 7 dni.
                """.formatted(sender, name, admin ? "Administrator" : "Członek", link)
                : """
                %s invited you to join %s on Jexis as a %s.

                Sign in or create an account with this email address to review the invitation:
                %s

                This invitation expires in 7 days.
                """.formatted(sender, name, admin ? "company administrator" : "member", link);
        emails.sendEmailTask(new EmailTask(invitation.getEmail(),
                polish ? "Zaproszenie do firmy w Jexis" : "Your Jexis team invitation", body));
    }

    private String singleLine(String value) {
        return value.replaceAll("[\\p{Cntrl}\\p{Zl}\\p{Zp}]", " ");
    }
}
