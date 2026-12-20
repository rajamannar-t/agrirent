package in.agrisync.repository;

import in.agrisync.domain.entity.TransportLoad;
import in.agrisync.domain.enums.TransportLoadStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface TransportLoadRepository extends JpaRepository<TransportLoad, Long> {
    List<TransportLoad> findByFarmerIdOrderByCreatedAtDesc(Long farmerId);
    List<TransportLoad> findByStatusIn(Collection<TransportLoadStatus> statuses);
    List<TransportLoad> findByPickupDistrictIgnoreCaseAndStatusIn(String district, Collection<TransportLoadStatus> statuses);
}
