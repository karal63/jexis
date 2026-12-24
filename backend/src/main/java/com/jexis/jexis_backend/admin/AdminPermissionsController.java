package com.jexis.jexis_backend.admin;

import com.jexis.jexis_backend.auth.application.dto.AuthUser;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
public class AdminPermissionsController {
    private final AdminAuthorization authorization;

    @GetMapping("/admin/permissions")
    @PreAuthorize("@adminAuthorization.has('CONSOLE_ACCESS')")
    public Set<AdminPermission> permissions(@AuthenticationPrincipal AuthUser user) {
        return authorization.resolve(user);
    }
}
