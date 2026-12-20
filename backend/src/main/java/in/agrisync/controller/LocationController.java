package in.agrisync.controller;

import in.agrisync.domain.entity.LocationHub;
import in.agrisync.repository.LocationHubRepository;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class LocationController {

    private final LocationHubRepository hubRepository;

    public LocationController(LocationHubRepository hubRepository) {
        this.hubRepository = hubRepository;
    }

    @GetMapping("/health")
    public Map<String, String> health() {
        return Map.of("status", "ok", "timestamp", Instant.now().toString());
    }

    @GetMapping("/locations")
    public List<LocationHub> listHubs() {
        return hubRepository.findAll();
    }
}
