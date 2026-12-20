package in.agrisync.repository;

import in.agrisync.domain.entity.Review;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ReviewRepository extends JpaRepository<Review, Long> {
    List<Review> findByMachineIdOrderByCreatedAtDesc(Long machineId);
    boolean existsByBookingId(Long bookingId);
}
