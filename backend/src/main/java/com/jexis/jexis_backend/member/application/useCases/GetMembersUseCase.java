package com.jexis.jexis_backend.member.application.useCases;

import java.util.List;

import org.springframework.data.domain.Page;
import com.jexis.jexis_backend.admin.AdminQuery;
import java.util.UUID;
import java.util.Locale;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;

import com.jexis.jexis_backend.member.domain.entities.Member;
import com.jexis.jexis_backend.member.domain.enums.Role;
import com.jexis.jexis_backend.member.infrastructure.MemberRepository;

@Service
public class GetMembersUseCase {
    private final MemberRepository repo;

    public GetMembersUseCase(MemberRepository repo) {
        this.repo = repo;
    }

    public List<Member> execute() {
        List<Member> members = repo.findAll();
        return members;
    }

    public Page<Member> execute(int page, int pageSize, String search, Role role, String sortBy,
                                String sortDirection, UUID accountId, UUID userId, UUID recordId) {
        Pageable pageable = AdminQuery.page(page, pageSize, buildSort(sortBy, sortDirection));
        return repo.findMembersWithFilters(pageable, AdminQuery.literal(search), role, accountId, userId, recordId);
    }

    private Sort buildSort(String sortBy, String sortDirection) {
        Sort.Direction direction = AdminQuery.direction(sortDirection);
        String property = switch (sortBy == null ? "" : sortBy.trim().toLowerCase(Locale.ROOT)) {
            case "firstname" -> "user.firstName";
            case "lastname" -> "user.lastName";
            case "email" -> "user.email";
            case "role" -> "role";
            case "", "id" -> "id";
            default -> throw new AdminQuery.InvalidQuery();
        };
        return property.equals("id") ? Sort.by(direction, "id") : Sort.by(direction, property, "id");
    }
}
