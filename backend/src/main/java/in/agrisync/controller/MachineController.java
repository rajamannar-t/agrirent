package in.agrisync.controller;

import in.agrisync.domain.enums.MachineCategory;
import in.agrisync.domain.enums.UserRole;
import in.agrisync.dto.MachineDtos.MachineCreateRequest;
import in.agrisync.dto.MachineDtos.MachineResponse;
import in.agrisync.service.MachineService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/machines")
public class MachineController {

    private final MachineService machineService;

    public MachineController(MachineService machineService) {
        this.machineService = machineService;
    }

    @GetMapping
    public List<MachineResponse> searchNearby(
            @RequestParam(required = false, defaultValue = "Guntur") String district,
            @RequestParam(required = false) Double lat,
            @RequestParam(required = false) Double lng,
            @RequestParam(required = false) MachineCategory category,
            @RequestParam(required = false, defaultValue = "distance") String sortBy,
            @RequestParam(required = false, defaultValue = "30") Double maxKm
    ) {
        return machineService.findNearby(district, lat, lng, category, sortBy, maxKm);
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('MACHINERY_OWNER', 'ADMIN')")
    public ResponseEntity<MachineResponse> create(
            Authentication auth,
            @Valid @RequestBody MachineCreateRequest request
    ) {
        Long ownerId = (Long) auth.getPrincipal();
        return ResponseEntity.status(HttpStatus.CREATED).body(machineService.create(ownerId, request));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('MACHINERY_OWNER', 'ADMIN')")
    public ResponseEntity<Void> delete(Authentication auth, @PathVariable Long id) {
        Long userId = (Long) auth.getPrincipal();
        UserRole role = extractRole(auth);
        machineService.delete(userId, role, id);
        return ResponseEntity.noContent().build();
    }

    private UserRole extractRole(Authentication auth) {
        String authority = auth.getAuthorities().iterator().next().getAuthority().replace("ROLE_", "");
        return UserRole.valueOf(authority);
    }
}
