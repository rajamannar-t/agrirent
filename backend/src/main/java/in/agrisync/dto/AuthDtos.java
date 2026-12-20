package in.agrisync.dto;

import in.agrisync.domain.entity.User;
import in.agrisync.domain.enums.UserRole;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;

public final class AuthDtos {
    private AuthDtos() {}

    public record RegisterRequest(
            @NotBlank String fullName,
            @NotBlank @Email String email,
            @NotBlank String phone,
            @NotBlank @Size(min = 8, max = 72) String password,
            @NotNull UserRole role,
            @NotBlank String district,
            @NotBlank String village
    ) {}

    public record LoginRequest(
            @NotBlank @Email String email,
            @NotBlank String password
    ) {}

    public record PublicUserResponse(
            Long id,
            String fullName,
            String email,
            String phone,
            UserRole role,
            String district,
            String village,
            boolean active,
            Instant createdAt
    ) {
        public static PublicUserResponse from(User u) {
            return new PublicUserResponse(
                    u.getId(), u.getFullName(), u.getEmail(), u.getPhone(),
                    u.getRole(), u.getDistrict(), u.getVillage(), u.isActive(), u.getCreatedAt()
            );
        }
    }

    public record AuthResponse(String token, PublicUserResponse user) {}
}
