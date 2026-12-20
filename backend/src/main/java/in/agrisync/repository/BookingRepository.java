package in.agrisync.repository;

import in.agrisync.domain.entity.Booking;
import in.agrisync.domain.enums.BookingStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface BookingRepository extends JpaRepository<Booking, Long> {
    List<Booking> findByFarmerIdOrderByCreatedAtDesc(Long farmerId);
    List<Booking> findByOwnerIdOrderByCreatedAtDesc(Long ownerId);
    List<Booking> findByMachineIdAndStatusNotIn(Long machineId, Collection<BookingStatus> excluded);
    List<Booking> findByStatus(BookingStatus status);
}
