package in.agrisync.repository;

import in.agrisync.domain.entity.Vehicle;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface VehicleRepository extends JpaRepository<Vehicle, Long> {
    List<Vehicle> findByDistrictIgnoreCaseAndAvailableTrue(String district);
    List<Vehicle> findByAvailableTrue();
    List<Vehicle> findByOwnerIdOrderByCreatedAtDesc(Long ownerId);
}
