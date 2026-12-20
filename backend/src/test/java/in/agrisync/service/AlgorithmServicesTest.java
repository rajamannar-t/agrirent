package in.agrisync.service;

import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class AlgorithmServicesTest {

    @Test
    void edfSchedulesEarliestDeadlineFirst() {
        EdfSchedulerService service = new EdfSchedulerService();
        List<EdfSchedulerService.BookingJob> jobs = List.of(
                new EdfSchedulerService.BookingJob(1L, "Farmer A", LocalDate.of(2026, 12, 20), LocalDate.of(2026, 12, 23), 4),
                new EdfSchedulerService.BookingJob(2L, "Farmer B", LocalDate.of(2026, 12, 20), LocalDate.of(2026, 12, 20), 5),
                new EdfSchedulerService.BookingJob(3L, "Farmer C", LocalDate.of(2026, 12, 20), LocalDate.of(2026, 12, 21), 3)
        );

        var slots = service.schedule(jobs, 8);
        assertEquals(List.of(2L, 3L, 1L), slots.stream().map(EdfSchedulerService.ScheduledSlot::bookingId).toList());
        assertTrue(slots.stream().allMatch(EdfSchedulerService.ScheduledSlot::onTime));
    }

    @Test
    void ffdGroupsMultipleLoadsAndSplitsCost() {
        FfdBinPackingService service = new FfdBinPackingService();
        var vehicles = List.of(
                new FfdBinPackingService.VehicleBin(10L, "Guntur", 2000, BigDecimal.valueOf(2000)),
                new FfdBinPackingService.VehicleBin(11L, "Guntur", 1500, BigDecimal.valueOf(1500))
        );
        var loads = List.of(
                new FfdBinPackingService.LoadItem(1L, 101L, "Guntur", 900),
                new FfdBinPackingService.LoadItem(2L, 102L, "Guntur", 700),
                new FfdBinPackingService.LoadItem(3L, 103L, "Guntur", 600),
                new FfdBinPackingService.LoadItem(4L, 104L, "Guntur", 500)
        );

        var plan = service.pack(loads, vehicles);
        assertEquals(2, plan.trips().size());
        assertEquals(2, plan.tripsSaved());
        assertTrue(plan.unassignedLoadIds().isEmpty());
    }
}
