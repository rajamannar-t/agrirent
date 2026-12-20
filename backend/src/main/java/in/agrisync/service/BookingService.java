package in.agrisync.service;

import in.agrisync.domain.entity.Booking;
import in.agrisync.domain.entity.Machine;
import in.agrisync.domain.entity.User;
import in.agrisync.domain.enums.BookingStatus;
import in.agrisync.domain.enums.PaymentMethod;
import in.agrisync.domain.enums.RateUnit;
import in.agrisync.domain.enums.UserRole;
import in.agrisync.dto.BookingDtos.*;
import in.agrisync.repository.BookingRepository;
import in.agrisync.repository.MachineRepository;
import in.agrisync.repository.UserRepository;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.*;

@Service
public class BookingService {

    private static final Map<BookingStatus, Set<BookingStatus>> ALLOWED_TRANSITIONS = Map.of(
            BookingStatus.REQUESTED, Set.of(BookingStatus.CONFIRMED, BookingStatus.CANCELLED),
            BookingStatus.CONFIRMED, Set.of(BookingStatus.IN_PROGRESS, BookingStatus.CANCELLED),
            BookingStatus.IN_PROGRESS, Set.of(BookingStatus.COMPLETED, BookingStatus.CANCELLED),
            BookingStatus.COMPLETED, Set.of(BookingStatus.PAYMENT_RECORDED),
            BookingStatus.PAYMENT_RECORDED, Set.of(),
            BookingStatus.CANCELLED, Set.of()
    );

    private final BookingRepository bookingRepository;
    private final MachineRepository machineRepository;
    private final UserRepository userRepository;
    private final EdfSchedulerService edfScheduler;

    public BookingService(
            BookingRepository bookingRepository,
            MachineRepository machineRepository,
            UserRepository userRepository,
            EdfSchedulerService edfScheduler
    ) {
        this.bookingRepository = bookingRepository;
        this.machineRepository = machineRepository;
        this.userRepository = userRepository;
        this.edfScheduler = edfScheduler;
    }

    @Transactional
    public BookingResponse create(Long farmerId, CreateBookingRequest req) {
        if (req.deadlineDate().isBefore(req.startDate())) {
            throw new IllegalArgumentException("Deadline date must be on or after the start date.");
        }
        Machine machine = machineRepository.findById(req.machineId())
                .orElseThrow(() -> new IllegalArgumentException("Machine not found."));
        if (machine.getBlockedDates().contains(req.startDate())) {
            throw new IllegalStateException("Machine is blocked on " + req.startDate());
        }
        User farmer = userRepository.findById(farmerId)
                .orElseThrow(() -> new IllegalArgumentException("Farmer account not found."));

        BigDecimal unitRate = req.rateUnit() == RateUnit.DAY ? machine.getRatePerDay() : machine.getRatePerHour();
        int hoursForEdf = req.rateUnit() == RateUnit.DAY ? req.duration() * 8 : req.duration();

        Booking b = new Booking();
        b.setMachine(machine);
        b.setFarmer(farmer);
        b.setOwner(machine.getOwner());
        b.setStartDate(req.startDate());
        b.setDeadlineDate(req.deadlineDate());
        b.setDurationHours(hoursForEdf);
        b.setRateUnit(req.rateUnit());
        b.setUnitRate(unitRate);
        b.setTotalAmount(unitRate.multiply(BigDecimal.valueOf(req.duration())));
        b.setNotes(req.notes() == null ? "" : req.notes().trim());
        b.setStatus(BookingStatus.REQUESTED);

        Booking saved = bookingRepository.save(b);
        return BookingResponse.from(saved, computeGlobalRankMap(machine.getId()).get(saved.getId()));
    }

    @Transactional(readOnly = true)
    public List<BookingResponse> listForUser(Long userId, UserRole role) {
        List<Booking> list = switch (role) {
            case ADMIN -> bookingRepository.findAll();
            case MACHINERY_OWNER -> bookingRepository.findByOwnerIdOrderByCreatedAtDesc(userId);
            default -> bookingRepository.findByFarmerIdOrderByCreatedAtDesc(userId);
        };
        Map<Long, Map<Long, Integer>> machineRankCache = new HashMap<>();
        return list.stream().map(b -> {
            Long mId = b.getMachine().getId();
            var rankMap = machineRankCache.computeIfAbsent(mId, this::computeGlobalRankMap);
            return BookingResponse.from(b, rankMap.get(b.getId()));
        }).toList();
    }

    @Transactional(readOnly = true)
    public List<EdfSchedulerService.ScheduledSlot> scheduleForMachine(Long machineId) {
        List<Booking> active = bookingRepository.findByMachineIdAndStatusNotIn(
                machineId,
                List.of(BookingStatus.CANCELLED, BookingStatus.COMPLETED, BookingStatus.PAYMENT_RECORDED)
        );
        var jobs = active.stream()
                .map(b -> new EdfSchedulerService.BookingJob(
                        b.getId(), b.getFarmer().getFullName(), b.getStartDate(), b.getDeadlineDate(), b.getDurationHours()))
                .toList();
        return edfScheduler.schedule(jobs, 8);
    }

    @Transactional
    public BookingResponse updateStatus(Long userId, UserRole role, Long bookingId, UpdateBookingStatusRequest req) {
        Booking b = bookingRepository.findById(bookingId)
                .orElseThrow(() -> new IllegalArgumentException("Booking not found."));
        boolean isOwner = b.getOwner().getId().equals(userId);
        boolean isFarmer = b.getFarmer().getId().equals(userId);

        if (role != UserRole.ADMIN) {
            if (req.status() == BookingStatus.CANCELLED && !isFarmer && !isOwner) {
                throw new AccessDeniedException("Not authorized to cancel this booking.");
            }
            if (req.status() != BookingStatus.CANCELLED && !isOwner) {
                throw new AccessDeniedException("Only the machinery owner or admin can update job progress.");
            }
        }
        if (!ALLOWED_TRANSITIONS.getOrDefault(b.getStatus(), Set.of()).contains(req.status())) {
            throw new IllegalStateException("Cannot transition booking from " + b.getStatus() + " to " + req.status());
        }
        b.setStatus(req.status());
        if (req.status() == BookingStatus.PAYMENT_RECORDED) {
            b.setPaymentMethod(req.paymentMethod() != null ? req.paymentMethod() : PaymentMethod.UPI);
            b.setPaymentReference(req.paymentReference() != null ? req.paymentReference() : "REF-" + System.currentTimeMillis());
            b.setPaymentRecordedAt(Instant.now());
        }
        Booking saved = bookingRepository.save(b);
        return BookingResponse.from(saved, computeGlobalRankMap(saved.getMachine().getId()).get(saved.getId()));
    }

    private Map<Long, Integer> computeGlobalRankMap(Long machineId) {
        Map<Long, Integer> ranks = new HashMap<>();
        for (var slot : scheduleForMachine(machineId)) {
            ranks.put(slot.bookingId(), slot.priorityOrder());
        }
        return ranks;
    }
}
