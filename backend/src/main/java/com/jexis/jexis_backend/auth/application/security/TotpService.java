package com.jexis.jexis_backend.auth.application.security;

import com.eatthepath.otp.TimeBasedOneTimePasswordGenerator;
import com.jexis.jexis_backend.auth.domain.exception.TwoFactorException;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.time.*;
import java.util.Locale;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.stereotype.Service;

@Service
public class TotpService {
    private final TimeBasedOneTimePasswordGenerator generator =
            new TimeBasedOneTimePasswordGenerator(Duration.ofSeconds(30), 6, "HmacSHA1");

    public long verify(byte[] secret, String code, long lastUsed, Instant now) {
        if (code == null || !code.matches("[0-9]{6}")) throw TwoFactorException.invalid();
        var key = new SecretKeySpec(secret, generator.getAlgorithm());
        long step = now.getEpochSecond() / 30;
        try {
            for (long candidate : new long[]{step, step - 1, step + 1}) {
                String otp = generator.generateOneTimePasswordString(key, Instant.ofEpochSecond(candidate * 30), Locale.ROOT);
                if (MessageDigest.isEqual(otp.getBytes(StandardCharsets.US_ASCII), code.getBytes(StandardCharsets.US_ASCII))) {
                    if (candidate <= lastUsed) throw new TwoFactorException("MFA_REUSED");
                    return candidate;
                }
            }
        } catch (InvalidKeyException ex) {
            throw new IllegalStateException("Invalid TOTP key", ex);
        }
        throw TwoFactorException.invalid();
    }
}
