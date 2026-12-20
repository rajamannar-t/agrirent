package in.agrisync.config;

import in.agrisync.domain.entity.User;
import in.agrisync.domain.enums.UserRole;
import in.agrisync.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;

/**
 * Provisions the initial ADMIN account strictly from environment variables.
 * Public signup never allows ADMIN creation.
 */
@Component
public class AdminBootstrapRunner implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(AdminBootstrapRunner.class);

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final String adminEmail;
    private final String initialPassword;

    public AdminBootstrapRunner(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            @Value("${agrisync.admin.email:admin@agrisync.in}") String adminEmail,
            @Value("${agrisync.admin.initial-password:}") String initialPassword
    ) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.adminEmail = adminEmail;
        this.initialPassword = initialPassword;
    }

    @Override
    public void run(String... args) {
        if (userRepository.existsByRole(UserRole.ADMIN)) {
            return;
        }
        if (initialPassword == null || initialPassword.isBlank()) {
            log.warn("No ADMIN account exists yet. Set ADMIN_INITIAL_PASSWORD to provision the initial administrator.");
            return;
        }
        User admin = new User();
        admin.setFullName("AgriSync Administrator");
        admin.setEmail(adminEmail.trim().toLowerCase());
        admin.setPhone("9848000001");
        admin.setPasswordHash(passwordEncoder.encode(initialPassword));
        admin.setRole(UserRole.ADMIN);
        admin.setDistrict("Guntur");
        admin.setVillage("Guntur HQ");
        admin.setLatitude(new BigDecimal("16.3067000"));
        admin.setLongitude(new BigDecimal("80.4365000"));
        admin.setActive(true);
        userRepository.save(admin);
        log.info("Provisioned initial administrator account: {}", admin.getEmail());
    }
}
