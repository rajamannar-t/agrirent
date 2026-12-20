package in.agrisync.repository;

import in.agrisync.domain.entity.LocationHub;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface LocationHubRepository extends JpaRepository<LocationHub, Long> {
    List<LocationHub> findByDistrictIgnoreCase(String district);
}
