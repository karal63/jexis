package com.jexis.jexis_backend.user.application.useCases;

import com.jexis.jexis_backend.common.web.error.DomainException;
import com.jexis.jexis_backend.user.domain.entities.User;
import com.jexis.jexis_backend.user.domain.enums.UserRole;
import com.jexis.jexis_backend.user.domain.exceptions.UserNotFoundException;
import com.jexis.jexis_backend.user.infrastructure.UserRepository;
import java.util.Locale;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class GetUsersUseCase {
    private final UserRepository repo;

    public static class InvalidQuery extends DomainException {
        public InvalidQuery() {
            super(400, "INVALID_QUERY", "Invalid pagination, filter or sort parameter");
        }
    }

    // The administrative directory includes archived rows. Customer lookups still exclude them.
    public User detail(UUID id) {
        return repo.findById(id).orElseThrow(UserNotFoundException::new);
    }

    public Page<User> execute(int page, int pageSize, String search, UserRole role,
                              Boolean isActivated, String sortBy, String sortDirection) {
        if (page < 1 || pageSize < 1 || pageSize > 100 || (long) (page - 1) * pageSize > Integer.MAX_VALUE
                || (search != null && search.length() > 320)) throw new InvalidQuery();
        Sort.Direction direction = sortDirection == null ? Sort.Direction.DESC :
                Sort.Direction.fromOptionalString(sortDirection).orElseThrow(InvalidQuery::new);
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
        var pageable = PageRequest.of(page - 1, pageSize, Sort.by(direction, property, "id"));
        String term = search == null || search.isBlank() ? null :
                search.strip().replace("!", "!!").replace("%", "!%").replace("_", "!_");
        return repo.findUsersWithFilters(pageable, term, role, isActivated);
    }
}
