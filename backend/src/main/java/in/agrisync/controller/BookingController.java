package in.agrisync.controller;

import in.agrisync.domain.enums.UserRole;
import in.agrisync.dto.BookingDtos.*;
import in.agrisync.service.BookingService;
import in.agrisync.service.EdfSchedulerService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/bookings")
public class BookingController {

    private final BookingService bookingService;

    public BookingController(BookingService bookingService) {
        this.bookingService = bookingService;
    }

    @GetMapping
    public List<BookingResponse> list(Authentication auth) {
        return bookingService.listForUser((Long) auth.getPrincipal(), extractRole(auth));
    }

    @GetMapping("/schedule/edf/{machineId}")
    public List<EdfSchedulerService.ScheduledSlot> edfSchedule(@PathVariable Long machineId) {
        return bookingService.scheduleForMachine(machineId);
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('FARMER', 'ADMIN')")
    public ResponseEntity<BookingResponse> create(
            Authentication auth,
            @Valid @RequestBody CreateBookingRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(bookingService.create((Long) auth.getPrincipal(), request));
    }

    @PatchMapping("/{id}/status")
    public BookingResponse updateStatus(
            Authentication auth,
            @PathVariable Long id,
            @Valid @RequestBody UpdateBookingStatusRequest request
    ) {
        return bookingService.updateStatus((Long) auth.getPrincipal(), extractRole(auth), id, request);
    }

    private UserRole extractRole(Authentication auth) {
        String authority = auth.getAuthorities().iterator().next().getAuthority().replace("ROLE_", "");
        return UserRole.valueOf(authority);
    }
}
