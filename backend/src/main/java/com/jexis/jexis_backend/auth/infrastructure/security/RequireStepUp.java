package com.jexis.jexis_backend.auth.infrastructure.security;

import com.jexis.jexis_backend.auth.application.security.StepUpService.Purpose;
import java.lang.annotation.*;

@Retention(RetentionPolicy.RUNTIME)
@Target(ElementType.METHOD)
public @interface RequireStepUp {
    Purpose value();
}
