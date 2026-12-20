package com.jexis.jexis_backend.auth;

import com.jexis.jexis_backend.auth.application.security.TotpService;
import com.jexis.jexis_backend.auth.domain.exception.TwoFactorException;
import com.jexis.jexis_backend.auth.infrastructure.security.SecretEncryptionService;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.*;

class TotpServiceTest {
    @Test void rfc6238Sha1VectorWithSixDigitsAndBoundedDrift() {
        var totp = new TotpService();
        var secret = "12345678901234567890".getBytes(java.nio.charset.StandardCharsets.US_ASCII);
        assertThat(totp.verify(secret, "287082", -1, Instant.ofEpochSecond(59))).isEqualTo(1);
        assertThat(totp.verify(secret, "287082", -1, Instant.ofEpochSecond(60))).isEqualTo(1);
        assertThatThrownBy(() -> totp.verify(secret, "287082", 1, Instant.ofEpochSecond(59)))
                .isInstanceOf(TwoFactorException.class);
        assertThatThrownBy(() -> totp.verify(secret, "287082", -1, Instant.ofEpochSecond(90)))
                .isInstanceOf(TwoFactorException.class);
    }

    @Test void secretsAreRandomizedAndBoundToTheUser() {
        var encryption = new SecretEncryptionService("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=");
        var id = UUID.randomUUID();
        var secret = new byte[20];
        var encrypted = encryption.encrypt(id, secret);
        assertThat(encrypted).isNotEqualTo(encryption.encrypt(id, secret));
        assertThat(encryption.decrypt(id, encrypted)).isEqualTo(secret);
        assertThatThrownBy(() -> encryption.decrypt(UUID.randomUUID(), encrypted)).isInstanceOf(IllegalStateException.class);
        encrypted[14] ^= 1;
        assertThatThrownBy(() -> encryption.decrypt(id, encrypted)).isInstanceOf(IllegalStateException.class);
    }
}
