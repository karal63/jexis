package com.jexis.jexis_backend.user.application.useCases;

import com.jexis.jexis_backend.admin.AdminQuery;
import com.jexis.jexis_backend.admin.AdminQuery.InvalidQuery;
import com.jexis.jexis_backend.user.domain.entities.User;
import com.jexis.jexis_backend.user.domain.enums.UserRole;
import com.jexis.jexis_backend.user.domain.exceptions.UserNotFoundException;
import com.jexis.jexis_backend.user.infrastructure.UserRepository;
import java.util.Locale;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class GetUsersUseCase {
    private final UserRepository repo;

    // The administrative directory includes archived rows. Customer lookups still exclude them.
    public User detail(UUID id) {
        return repo.findById(id).orElseThrow(UserNotFoundException::new);
    }

    public Page<User> execute(int page, int pageSize, String search, UserRole role,
                              Boolean isActivated, String sortBy, String sortDirection) {
        Sort.Direction direction = AdminQuery.direction(sortDirection);
        String property = switch (sortBy == null ? "" : sortBy.trim().toLowerCase(Locale.ROOT)) {
            case "", "createdat" -> "createdAt";
            case "firstname" -> "firstName";
            case "lastname" -> "lastName";
            case "email" -> "email";
            case "phonenumber" -> "phoneNumber";
            case "isactivated" -> "isActivated";
            case "publicid" -> "publicId";
            default -> throw new InvalidQuery();
        };
        var pageable = AdminQuery.page(page, pageSize, Sort.by(direction, property, "id"));
        String term = AdminQuery.literal(AdminQuery.search(null, search));
        return repo.findUsersWithFilters(pageable, term, role, isActivated);
    }
}
