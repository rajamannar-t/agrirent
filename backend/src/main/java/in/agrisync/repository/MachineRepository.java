package in.agrisync.repository;

import in.agrisync.domain.entity.Machine;
import in.agrisync.domain.enums.MachineCategory;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface MachineRepository extends JpaRepository<Machine, Long> {
    List<Machine> findByOwnerIdOrderByCreatedAtDesc(Long ownerId);
    List<Machine> findByCategory(MachineCategory category);
}
