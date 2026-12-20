package in.agrisync.dto;

import in.agrisync.domain.enums.VehicleType;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public final class TransportDtos {
    private TransportDtos() {}

    public record CreateVehicleRequest(
            @NotBlank String name,
            @NotBlank String registrationNumber,
            @NotNull VehicleType type,
            @Min(200) int capacityKg,
            @NotNull @DecimalMin("300.0") BigDecimal ratePerTrip,
            @NotNull @DecimalMin("5.0") BigDecimal ratePerKm,
            @NotBlank String district,
            @NotBlank String village
    ) {}

    public record CreateLoadRequest(
            @NotBlank String commodity,
            @Min(25) int weightKg,
            @NotBlank String pickupDistrict,
            @NotBlank String pickupVillage,
            @NotBlank String dropMarket,
            @NotNull LocalDate neededByDate
    ) {}

    public record AcceptTripRequest(
            @NotNull Long vehicleId,
            @NotEmpty List<Long> loadIds,
            String tripCode
    ) {}
}
