package com.jexis.jexis_backend.auth.presentation;

import com.jexis.jexis_backend.auth.application.dto.AuthUser;
import com.jexis.jexis_backend.auth.application.security.StepUpService;
import com.jexis.jexis_backend.auth.application.useCases.ManageTwoFactorUseCase;
import com.jexis.jexis_backend.auth.application.useCases.ManageTwoFactorUseCase.*;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/me/2fa")
@RequiredArgsConstructor
public class TwoFactorController {
    private final ManageTwoFactorUseCase management;
    private final StepUpService stepUp;
    private static final String ACTION = "X-Jexis-Action=two-factor";

    public record Credentials(String password, String code, String challengeId) {}

    @GetMapping
    public Status status(@AuthenticationPrincipal AuthUser user) {
        return management.status(user);
    }

    @PostMapping(value = "/setup", headers = ACTION)
    public Setup setup(@AuthenticationPrincipal AuthUser user, @RequestBody Credentials body) {
        return management.setup(user, body.password(), body.code());
    }

    @PostMapping(value = "/confirm", headers = ACTION)
    public RecoveryCodes confirm(@AuthenticationPrincipal AuthUser user, @RequestBody Credentials body) {
        return management.confirm(user, body.challengeId(), body.code());
    }

    @PostMapping(value = "/disable", headers = ACTION)
    public void disable(@AuthenticationPrincipal AuthUser user, @RequestBody Credentials body) {
        management.disable(user, body.password(), body.code());
    }

    @PostMapping(value = "/recovery-codes", headers = ACTION)
    public RecoveryCodes regenerate(@AuthenticationPrincipal AuthUser user, @RequestBody Credentials body) {
        return management.regenerate(user, body.password(), body.code());
    }

    @PostMapping(value = "/step-up", headers = ACTION)
    public StepUpService.Grant verify(@AuthenticationPrincipal AuthUser user, @RequestBody Credentials body) {
        return stepUp.verify(user, body.challengeId(), body.password(), body.code());
    }
}
