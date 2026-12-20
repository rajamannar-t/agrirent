package in.agrisync.controller;

import in.agrisync.domain.entity.User;
import in.agrisync.domain.enums.BookingStatus;
import in.agrisync.dto.AuthDtos.PublicUserResponse;
import in.agrisync.repository.BookingRepository;
import in.agrisync.repository.MachineRepository;
import in.agrisync.repository.UserRepository;
import in.agrisync.repository.VehicleRepository;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/admin")
@PreAuthorize("hasRole('ADMIN')")
public class AdminController {

    private final UserRepository userRepository;
    private final MachineRepository machineRepository;
    private final VehicleRepository vehicleRepository;
    private final BookingRepository bookingRepository;

    public AdminController(
            UserRepository userRepository,
            MachineRepository machineRepository,
            VehicleRepository vehicleRepository,
            BookingRepository bookingRepository
    ) {
        this.userRepository = userRepository;
        this.machineRepository = machineRepository;
        this.vehicleRepository = vehicleRepository;
        this.bookingRepository = bookingRepository;
    }

    @GetMapping("/overview")
    public Map<String, Object> overview() {
        BigDecimal recordedRevenue = bookingRepository.findByStatus(BookingStatus.PAYMENT_RECORDED).stream()
                .map(b -> b.getTotalAmount())
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        List<PublicUserResponse> users = userRepository.findAll().stream()
                .map(PublicUserResponse::from)
                .toList();

        return Map.of(
                "totalUsers", users.size(),
                "totalMachines", machineRepository.count(),
                "totalVehicles", vehicleRepository.count(),
                "totalBookings", bookingRepository.count(),
                "revenueRecorded", recordedRevenue,
                "users", users
        );
    }

    @PatchMapping("/users/{id}/toggle")
    public PublicUserResponse toggleActive(@PathVariable Long id) {
        User user = userRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("User not found."));
        user.setActive(!user.isActive());
        return PublicUserResponse.from(userRepository.save(user));
    }
}
