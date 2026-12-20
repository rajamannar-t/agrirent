package in.agrisync.dto;

import in.agrisync.domain.entity.Machine;
import in.agrisync.domain.enums.MachineCategory;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Set;

public final class MachineDtos {
    private MachineDtos() {}

    public record MachineCreateRequest(
            @NotBlank String name,
            @NotNull MachineCategory category,
            @NotBlank String brandModel,
            @NotBlank String powerSpec,
            String description,
            @NotNull @DecimalMin("50.0") BigDecimal ratePerHour,
            @NotNull @DecimalMin("300.0") BigDecimal ratePerDay,
            @NotBlank String district,
            @NotBlank String village,
            Set<LocalDate> blockedDates
    ) {}

    public record MachineResponse(
            Long id,
            Long ownerId,
            String ownerName,
            String name,
            MachineCategory category,
            String brandModel,
            String powerSpec,
            String description,
            BigDecimal ratePerHour,
            BigDecimal ratePerDay,
            boolean available,
            String district,
            String village,
            BigDecimal avgRating,
            int reviewCount,
            Set<LocalDate> blockedDates,
            Double distanceKm,
            Integer durationMinutes,
            String distanceSource
    ) {
        public static MachineResponse from(Machine m, Double distanceKm, Integer mins, String src) {
            return new MachineResponse(
                    m.getId(), m.getOwner().getId(), m.getOwner().getFullName(),
                    m.getName(), m.getCategory(), m.getBrandModel(), m.getPowerSpec(), m.getDescription(),
                    m.getRatePerHour(), m.getRatePerDay(), m.isAvailable(),
                    m.getDistrict(), m.getVillage(), m.getAvgRating(), m.getReviewCount(),
                    m.getBlockedDates(), distanceKm, mins, src
            );
        }
    }
}
