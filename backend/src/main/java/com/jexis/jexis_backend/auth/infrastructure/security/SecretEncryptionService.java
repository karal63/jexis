package com.jexis.jexis_backend.auth.infrastructure.security;

import java.nio.ByteBuffer;
import java.security.*;
import java.util.*;
import javax.crypto.Cipher;
import javax.crypto.spec.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service
public class SecretEncryptionService {
    private static final byte VERSION = 1;
    private final SecureRandom random = new SecureRandom();
    private final SecretKeySpec key;

    public SecretEncryptionService(@Value("${application.mfa.key:}") String configured) {
        byte[] bytes = Base64.getDecoder().decode(configured);
        if (bytes.length != 32) throw new IllegalStateException("MFA_ENCRYPTION_KEY must encode 32 bytes");
        key = new SecretKeySpec(bytes, "AES");
    }

    // Version | 96-bit nonce | ciphertext and GCM tag. Bind each secret to its owner.
    public byte[] encrypt(UUID user, byte[] secret) {
        byte[] nonce = new byte[12];
        random.nextBytes(nonce);
        byte[] encrypted = crypt(Cipher.ENCRYPT_MODE, user, nonce, secret);
        return ByteBuffer.allocate(13 + encrypted.length).put(VERSION).put(nonce).put(encrypted).array();
    }

    public byte[] decrypt(UUID user, byte[] encrypted) {
        if (encrypted[0] != VERSION) throw new IllegalStateException("Unknown MFA key version");
        return crypt(Cipher.DECRYPT_MODE, user, Arrays.copyOfRange(encrypted, 1, 13),
                Arrays.copyOfRange(encrypted, 13, encrypted.length));
    }

    private byte[] crypt(int mode, UUID user, byte[] nonce, byte[] input) {
        try {
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(mode, key, new GCMParameterSpec(128, nonce));
            cipher.updateAAD(ByteBuffer.allocate(17).put(VERSION).putLong(user.getMostSignificantBits())
                    .putLong(user.getLeastSignificantBits()).array());
            return cipher.doFinal(input);
        } catch (GeneralSecurityException ex) {
            throw new IllegalStateException("MFA secret unavailable", ex);
        }
    }
}
