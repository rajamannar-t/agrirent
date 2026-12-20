package in.agrisync.controller;

import in.agrisync.domain.entity.Booking;
import in.agrisync.domain.entity.Machine;
import in.agrisync.domain.entity.Review;
import in.agrisync.domain.enums.BookingStatus;
import in.agrisync.repository.BookingRepository;
import in.agrisync.repository.MachineRepository;
import in.agrisync.repository.ReviewRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;

@RestController
@RequestMapping("/api/reviews")
public class ReviewController {

    public record CreateReviewRequest(
            @NotNull Long bookingId,
            @Min(1) @Max(5) int rating,
            @NotBlank String comment
    ) {}

    private final ReviewRepository reviewRepository;
    private final BookingRepository bookingRepository;
    private final MachineRepository machineRepository;

    public ReviewController(
            ReviewRepository reviewRepository,
            BookingRepository bookingRepository,
            MachineRepository machineRepository
    ) {
        this.reviewRepository = reviewRepository;
        this.bookingRepository = bookingRepository;
        this.machineRepository = machineRepository;
    }

    @GetMapping
    public List<Review> listByMachine(@RequestParam Long machineId) {
        return reviewRepository.findByMachineIdOrderByCreatedAtDesc(machineId);
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('FARMER', 'ADMIN')")
    @Transactional
    public ResponseEntity<Review> create(
            Authentication auth,
            @Valid @RequestBody CreateReviewRequest req
    ) {
        Long userId = (Long) auth.getPrincipal();
        Booking booking = bookingRepository.findById(req.bookingId())
                .orElseThrow(() -> new IllegalArgumentException("Booking not found."));
        if (!booking.getFarmer().getId().equals(userId)) {
            throw new AccessDeniedException("Only the booking farmer can submit a review.");
        }
        if (booking.getStatus() != BookingStatus.COMPLETED && booking.getStatus() != BookingStatus.PAYMENT_RECORDED) {
            throw new IllegalStateException("Reviews can only be submitted after work is completed.");
        }
        if (reviewRepository.existsByBookingId(booking.getId())) {
            throw new IllegalStateException("This booking has already been reviewed.");
        }

        Review review = new Review();
        review.setBooking(booking);
        review.setMachine(booking.getMachine());
        review.setFarmer(booking.getFarmer());
        review.setRating(req.rating());
        review.setComment(req.comment().trim());
        Review saved = reviewRepository.save(review);

        Machine machine = booking.getMachine();
        List<Review> all = reviewRepository.findByMachineIdOrderByCreatedAtDesc(machine.getId());
        double avg = all.stream().mapToInt(Review::getRating).average().orElse(0.0);
        machine.setAvgRating(BigDecimal.valueOf(avg).setScale(2, RoundingMode.HALF_UP));
        machine.setReviewCount(all.size());
        machineRepository.save(machine);

        return ResponseEntity.status(HttpStatus.CREATED).body(saved);
    }
}
