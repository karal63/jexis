package com.jexis.jexis_backend.invitation.domain;

import com.jexis.jexis_backend.common.web.error.DomainException;

public class InvitationException extends DomainException {
    public InvitationException(int status, String code, String message) {
        super(status, code, message);
    }

    public static InvitationException missing() {
        return new InvitationException(404, "INVITATION_NOT_FOUND", "Invitation unavailable");
    }
}
