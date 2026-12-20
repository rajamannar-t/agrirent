package in.agrisync.service;

import in.agrisync.domain.entity.LocationHub;
import in.agrisync.domain.entity.User;
import in.agrisync.domain.enums.UserRole;
import in.agrisync.dto.AuthDtos.*;
import in.agrisync.repository.LocationHubRepository;
import in.agrisync.repository.UserRepository;
import in.agrisync.security.JwtService;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;

@Service
public class AuthService {

    private final UserRepository userRepository;
    private final LocationHubRepository locationHubRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;

    public AuthService(
            UserRepository userRepository,
            LocationHubRepository locationHubRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService
    ) {
        this.userRepository = userRepository;
        this.locationHubRepository = locationHubRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
    }

    @Transactional
    public AuthResponse register(RegisterRequest req) {
        if (req.role() == UserRole.ADMIN) {
            throw new IllegalArgumentException("Admin accounts cannot be created via public signup.");
        }
        String email = req.email().trim().toLowerCase();
        if (userRepository.existsByEmailIgnoreCase(email)) {
            throw new IllegalStateException("An account with this email already exists.");
        }
        LocationHub hub = locationHubRepository.findByDistrictIgnoreCase(req.district())
                .stream().findFirst().orElse(null);

        User user = new User();
        user.setFullName(req.fullName().trim());
        user.setEmail(email);
        user.setPhone(req.phone().trim());
        user.setPasswordHash(passwordEncoder.encode(req.password()));
        user.setRole(req.role());
        user.setDistrict(req.district().trim());
        user.setVillage(req.village().trim());
        user.setLatitude(hub != null ? hub.getLatitude() : new BigDecimal("16.3067000"));
        user.setLongitude(hub != null ? hub.getLongitude() : new BigDecimal("80.4365000"));
        user.setActive(true);

        User saved = userRepository.save(user);
        return new AuthResponse(jwtService.generateToken(saved), PublicUserResponse.from(saved));
    }

    @Transactional(readOnly = true)
    public AuthResponse login(LoginRequest req) {
        User user = userRepository.findByEmailIgnoreCase(req.email().trim())
                .orElseThrow(() -> new IllegalArgumentException("Invalid email or password."));
        if (!user.isActive()) {
            throw new IllegalStateException("This account has been deactivated by an administrator.");
        }
        if (!passwordEncoder.matches(req.password(), user.getPasswordHash())) {
            throw new IllegalArgumentException("Invalid email or password.");
        }
        return new AuthResponse(jwtService.generateToken(user), PublicUserResponse.from(user));
    }
}
