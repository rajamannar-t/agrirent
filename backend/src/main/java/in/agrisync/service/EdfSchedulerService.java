package in.agrisync.service;

import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

/**
 * Earliest Deadline First (EDF) scheduling service for competing machinery bookings.
 * Orders active bookings by ascending deadline date to minimize maximum lateness.
 */
@Service
public class EdfSchedulerService {

    public record BookingJob(
            Long bookingId,
            String farmerName,
            LocalDate startDate,
            LocalDate deadlineDate,
            int durationHours
    ) {}

    public record ScheduledSlot(
            Long bookingId,
            String farmerName,
            int priorityOrder,
            int scheduledStartHour,
            int scheduledEndHour,
            int deadlineHour,
            int tardinessHours,
            boolean onTime
    ) {}

    public List<ScheduledSlot> schedule(List<BookingJob> jobs, int workHoursPerDay) {
        if (jobs == null || jobs.isEmpty()) {
            return List.of();
        }
        LocalDate baseline = jobs.stream()
                .map(BookingJob::startDate)
                .min(Comparator.naturalOrder())
                .orElse(LocalDate.now());

        List<BookingJob> sorted = new ArrayList<>(jobs);
        sorted.sort(Comparator
                .comparing(BookingJob::deadlineDate)
                .thenComparing(BookingJob::startDate)
                .thenComparingInt(BookingJob::durationHours));

        List<ScheduledSlot> result = new ArrayList<>();
        int cursor = 0;
        int rank = 1;

        for (BookingJob job : sorted) {
            int releaseHour = (int) Math.max(0, ChronoUnit.DAYS.between(baseline, job.startDate())) * workHoursPerDay;
            int start = Math.max(cursor, releaseHour);
            int end = start + Math.max(1, job.durationHours());
            int deadlineHour = ((int) Math.max(0, ChronoUnit.DAYS.between(baseline, job.deadlineDate())) + 1) * workHoursPerDay;
            int tardiness = Math.max(0, end - deadlineHour);
            result.add(new ScheduledSlot(
                    job.bookingId(),
                    job.farmerName(),
                    rank++,
                    start,
                    end,
                    deadlineHour,
                    tardiness,
                    tardiness == 0
            ));
            cursor = end;
        }
        return result;
    }
}
