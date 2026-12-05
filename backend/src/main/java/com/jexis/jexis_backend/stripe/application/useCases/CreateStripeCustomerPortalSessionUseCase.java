package com.jexis.jexis_backend.stripe.application.useCases;

import com.stripe.StripeClient;
import com.stripe.exception.StripeException;
import com.stripe.model.billingportal.Session;
import com.stripe.param.billingportal.SessionCreateParams;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class CreateStripeCustomerPortalSessionUseCase {
    @Value("${application.origin}")
    private String origin;
    private final StripeClient client;

    public String execute(String customerId) {
        String returnUrl = origin.replaceFirst("/+$", "") + "/app/settings?tab=billing";
        var afterCompletion = SessionCreateParams.FlowData.AfterCompletion.builder()
                .setType(SessionCreateParams.FlowData.AfterCompletion.Type.REDIRECT)
                .setRedirect(SessionCreateParams.FlowData.AfterCompletion.Redirect.builder()
                        .setReturnUrl(returnUrl)
                        .build())
                .build();
        try {
            SessionCreateParams params = SessionCreateParams.builder()
                    .setCustomer(customerId)
                    .setReturnUrl(returnUrl)
                    .setFlowData(SessionCreateParams.FlowData.builder()
                            .setType(SessionCreateParams.FlowData.Type.PAYMENT_METHOD_UPDATE)
                            .setAfterCompletion(afterCompletion)
                            .build())
                    .build();

            Session session = client.v1().billingPortal().sessions().create(params);
            return session.getUrl();
        } catch (StripeException e) {
            throw new RuntimeException("Failed to create Stripe customer portal session", e);
        }
    }
}
