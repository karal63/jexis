package com.jexis.jexis_backend.user.presentation;

import com.jexis.jexis_backend.auth.infrastructure.security.RequireStepUp;
import com.jexis.jexis_backend.auth.application.security.StepUpService.Purpose;
import java.net.URI;
import java.util.List;
import java.util.UUID;

import com.jexis.jexis_backend.auth.application.dto.AuthUser;
import com.jexis.jexis_backend.user.application.dto.*;
import com.jexis.jexis_backend.user.application.useCases.*;
import com.jexis.jexis_backend.user.domain.entities.User;
import com.stripe.model.PaymentMethod;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.data.domain.Page;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import com.jexis.jexis_backend.common.dtoHelpers.DtoHelper;
import jakarta.validation.Valid;

/**
 * UserController
 * <p>
 * REST controller in the presentation layer responsible for exposing
 * user-related HTTP endpoints.
 * <p>
 * It handles request routing, input validation, and response mapping,
 * delegating all business logic execution to dedicated user use case
 * services (application layer).
 * <p>
 * This class does not contain domain logic; its role is limited to
 * orchestrating request/response flow between the client and the
 * application layer.
 * <p>
 * Author: Leo
 */
@RestController
@RequestMapping("")
@RequiredArgsConstructor
public class UserController {
    private final GetUsersUseCase getUsersUseCase;
    private final CreateUserUseCase createUserUseCase;
    private final DeleteUserUseCase deleteUserUseCase;
    private final EditUserUseCase editUserUseCase;
    private final ChangePasswordUseCase changePasswordUseCase;
    private final DtoHelper dtoHelper;
    private final ConfirmPasswordResetUseCase confirmPasswordResetUseCase;
    private final RequestPasswordChangeUseCase requestPasswordChangeUseCase;
    private final ResendActivationLinkUseCase resendActivationLinkUseCase;
    private final ActivateUserUseCase activateUserUseCase;
    private final GetPaymentMethodsUseCase getPaymentMethodsUseCase;
    private final CreatePaymentMethodSetupUseCase createPaymentMethodSetupUseCase;
    private final DeletePaymentMethodUseCase deletePaymentMethodUseCase;
    private @Value("${application.origin}") String applicationOrigin;

    @GetMapping("/admin/users")
    @PreAuthorize("@adminAuthorization.has('USERS_READ')")
    public UserPageAdminResponseDto getUsers(
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int pageSize,
            @RequestParam(required = false) String search,
            @RequestHeader(value = "X-Jexis-Search", required = false) String encodedSearch,
            @RequestParam(required = false) com.jexis.jexis_backend.user.domain.enums.UserRole role,
            @RequestParam(required = false) Boolean isActivated,
            @RequestParam(required = false) String sortBy,
            @RequestParam(required = false) String sortDirection) {
        // The console keeps personal search terms out of URLs and access logs.
        if (encodedSearch != null) {
            try {
                search = java.net.URLDecoder.decode(encodedSearch, java.nio.charset.StandardCharsets.UTF_8);
            } catch (IllegalArgumentException ex) {
                throw new GetUsersUseCase.InvalidQuery();
            }
        }
        Page<User> pageResult =
                getUsersUseCase.execute(page, pageSize, search, role, isActivated, sortBy, sortDirection);
        return mapToPageAdminResponse(pageResult, page, pageSize);
    }

    /**
     * Retrieves a single user by their identifier.
     * <p>
     * Endpoint: GET /user/list/{id}
     *
     * @param id the unique identifier of the user to retrieve
     * @return the matching user entity
     */
    @GetMapping("/admin/users/{id}")
    @PreAuthorize("@adminAuthorization.has('USERS_READ')")
    public UserAdminResponseDto getUser(@PathVariable UUID id) {
        return dtoHelper.toUserAdminDto(getUsersUseCase.detail(id));
    }

    /**
     * Creates a new user account.
     * <p>
     * Endpoint: POST /user/create
     *
     * @param body the request payload containing user creation details
     * @return the newly created user entity
     */
    @RequireStepUp(Purpose.CREATE_USER)
    @PostMapping("/admin/users/create")
    @PreAuthorize("@adminAuthorization.canCreate(#body.roles)")
    public UserAdminResponseDto createUsers(@Valid @RequestBody AdminCreateDto body) {
        CreateDto dto = new CreateDto(body.getFirstName(), body.getLastName(), body.getEmail(), body.getPhoneNumber(),
                body.getPassword());
        return dtoHelper.toUserAdminDto(createUserUseCase.execute(dto, body.getRoles()));
    }

    /**
     * Deletes a user by their identifier.
     * <p>
     * Endpoint: DELETE /user/delete/{id}
     *
     * @param id the unique identifier of the user to delete
     * @return a confirmation message after successful deletion
     */
    @RequireStepUp(Purpose.DELETE_ACCOUNT)
    @PostMapping("/users/{id}/delete")
    @PreAuthorize("authentication.principal.id() == #id or @adminAuthorization.has('USERS_DELETE')")
    public String deleteUser(@PathVariable UUID id) {
        deleteUserUseCase.execute(id);
        return "User deleted successfully";
    }

    /**
     * Updates an existing user with the provided changes.
     * Endpoint: PATCH /user/edit/{id}
     *
     * @param editDto the user update payload
     * @param id      the unique identifier of the user to update
     * @return an optional updated user entity
     */
    @PatchMapping("/users/{id}/edit")
    @PreAuthorize("authentication.principal.id() == #id or @adminAuthorization.has('USERS_EDIT')")
    public UserResponseDto editUser(@Valid @RequestBody EditDto editDto, @PathVariable UUID id,
                                    @AuthenticationPrincipal AuthUser actor) {
        return dtoHelper.toUserDto(editUserUseCase.execute(id, editDto), !actor.id().equals(id));
    }

    /**
     * Changes a user's password.
     * <p>
     * Endpoint: PATCH /admin/users/{id}/password
     *
     * @param passwordDto the request payload containing the new password
     * @param id          the unique identifier of the user whose password will be updated
     * @return the updated user entity
     */
    @RequireStepUp(Purpose.CHANGE_PASSWORD)
    @PatchMapping("/admin/users/{id}/password")
    @PreAuthorize("@adminAuthorization.has('USERS_PASSWORD')")
    public UserAdminResponseDto changePassword(@Valid @RequestBody ChangePasswordDto passwordDto, @PathVariable UUID id) {
        return dtoHelper.toUserAdminDto(changePasswordUseCase.execute(id, passwordDto.getPassword()));
    }

    @RequireStepUp(Purpose.CHANGE_PASSWORD)
    @PostMapping("/users/change-password")
    public ResponseEntity<String> requestPasswordReset(@AuthenticationPrincipal AuthUser user) {
        requestPasswordChangeUseCase.execute(new RequestPasswordChangeDto(user.email()));
        return ResponseEntity.ok("We sent your password reset link to your email");
    }

    @PostMapping("/users/reset-password/confirm")
    public ResponseEntity<String> confirmPasswordReset(@Valid @RequestBody ConfirmPasswordResetDto body) {
        confirmPasswordResetUseCase.execute(body);
        return ResponseEntity.ok("Password changed successfully.");
    }

    @PostMapping("/me/activation-email")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void resendActivationLink(@AuthenticationPrincipal AuthUser user) {
        resendActivationLinkUseCase.execute(user.id());
    }

    @GetMapping("/user/activate")
    public ResponseEntity<Void> activateUser(@RequestParam String token) {
        activateUserUseCase.execute(token);

        String redirectUrl = applicationOrigin.replaceAll("/+$", "") + "/app";
        return ResponseEntity.status(302).location(URI.create(redirectUrl)).build();
    }

    @GetMapping({"/me/payment-methods", "/me/payment_methods"})
    public List<PaymentMethodResponseDto> getPaymentMethods(@AuthenticationPrincipal AuthUser user) {
        List<PaymentMethod> paymentMethods = getPaymentMethodsUseCase.execute(user.id());
        return paymentMethods.stream().map(dtoHelper::toPaymentMethodDto).toList();
    }

    @PostMapping("/me/payment-methods/setup")
    public String createPaymentMethodSetup(@AuthenticationPrincipal AuthUser user) {
        return createPaymentMethodSetupUseCase.execute(user.id());
    }

    @DeleteMapping("/me/payment-methods/{paymentMethodId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void detachPaymentMethod(
            @AuthenticationPrincipal AuthUser user,
            @PathVariable String paymentMethodId
    ) {
        deletePaymentMethodUseCase.execute(user.id(), paymentMethodId);
    }

    private UserPageAdminResponseDto mapToPageAdminResponse(org.springframework.data.domain.Page<com.jexis.jexis_backend.user.domain.entities.User> usersPage, int page, int pageSize) {
        java.util.List<UserAdminResponseDto> items = usersPage.getContent().stream()
                .map(dtoHelper::toUserAdminDto)
                .toList();
        return new UserPageAdminResponseDto(
                items,
                page,
                pageSize,
                usersPage.getTotalElements(),
                usersPage.getTotalPages());
    }

    private UserPageResponseDto mapToPageResponse(org.springframework.data.domain.Page<com.jexis.jexis_backend.user.domain.entities.User> usersPage, int page, int pageSize) {
        java.util.List<UserResponseDto> items = usersPage.getContent().stream()
                .map(dtoHelper::toUserDto)
                .toList();
        return new UserPageResponseDto(
                items,
                page,
                pageSize,
                usersPage.getTotalElements(),
                usersPage.getTotalPages());
    }
}
