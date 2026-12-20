package in.agrisync.controller;

import in.agrisync.domain.entity.TransportLoad;
import in.agrisync.domain.entity.Vehicle;
import in.agrisync.domain.enums.UserRole;
import in.agrisync.dto.TransportDtos.*;
import in.agrisync.service.FfdBinPackingService;
import in.agrisync.service.TransportService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/transport")
public class TransportController {

    private final TransportService transportService;

    public TransportController(TransportService transportService) {
        this.transportService = transportService;
    }

    @PostMapping("/vehicles")
    @PreAuthorize("hasAnyRole('VEHICLE_OWNER', 'ADMIN')")
    public ResponseEntity<Vehicle> addVehicle(
            Authentication auth,
            @Valid @RequestBody CreateVehicleRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(transportService.createVehicle((Long) auth.getPrincipal(), request));
    }

    @PostMapping("/loads")
    @PreAuthorize("hasAnyRole('FARMER', 'ADMIN')")
    public ResponseEntity<TransportLoad> addLoad(
            Authentication auth,
            @Valid @RequestBody CreateLoadRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(transportService.createLoad((Long) auth.getPrincipal(), request));
    }

    @GetMapping("/optimize")
    public FfdBinPackingService.OptimizationPlan optimize(
            @RequestParam(required = false, defaultValue = "All") String district
    ) {
        return transportService.optimize(district);
    }

    @PostMapping("/trips/accept")
    @PreAuthorize("hasAnyRole('VEHICLE_OWNER', 'ADMIN')")
    public ResponseEntity<Void> acceptTrip(
            Authentication auth,
            @Valid @RequestBody AcceptTripRequest request
    ) {
        String authority = auth.getAuthorities().iterator().next().getAuthority().replace("ROLE_", "");
        transportService.acceptTrip((Long) auth.getPrincipal(), UserRole.valueOf(authority), request);
        return ResponseEntity.ok().build();
    }
}
