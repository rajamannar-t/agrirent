package in.agrisync.dto;

import in.agrisync.domain.entity.Booking;
import in.agrisync.domain.enums.BookingStatus;
import in.agrisync.domain.enums.PaymentMethod;
import in.agrisync.domain.enums.RateUnit;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.time.LocalDate;

public final class BookingDtos {
    private BookingDtos() {}

    public record CreateBookingRequest(
            @NotNull Long machineId,
            @NotNull LocalDate startDate,
            @NotNull LocalDate deadlineDate,
            @Min(1) int duration,
            @NotNull RateUnit rateUnit,
            String notes
    ) {}

    public record UpdateBookingStatusRequest(
            @NotNull BookingStatus status,
            PaymentMethod paymentMethod,
            String paymentReference
    ) {}

    public record BookingResponse(
            Long id,
            Long machineId,
            String machineName,
            String farmerName,
            String ownerName,
            LocalDate startDate,
            LocalDate deadlineDate,
            int durationHours,
            RateUnit rateUnit,
            BigDecimal totalAmount,
            BookingStatus status,
            PaymentMethod paymentMethod,
            String paymentReference,
            Integer edfPriorityRank
    ) {
        public static BookingResponse from(Booking b, Integer edfRank) {
            return new BookingResponse(
                    b.getId(), b.getMachine().getId(), b.getMachine().getName(),
                    b.getFarmer().getFullName(), b.getOwner().getFullName(),
                    b.getStartDate(), b.getDeadlineDate(), b.getDurationHours(),
                    b.getRateUnit(), b.getTotalAmount(), b.getStatus(),
                    b.getPaymentMethod(), b.getPaymentReference(), edfRank
            );
        }
    }
}
