package in.agrisync.service;

import in.agrisync.domain.entity.LocationHub;
import in.agrisync.domain.entity.Machine;
import in.agrisync.domain.entity.User;
import in.agrisync.domain.enums.MachineCategory;
import in.agrisync.domain.enums.UserRole;
import in.agrisync.dto.MachineDtos.MachineCreateRequest;
import in.agrisync.dto.MachineDtos.MachineResponse;
import in.agrisync.repository.LocationHubRepository;
import in.agrisync.repository.MachineRepository;
import in.agrisync.repository.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.*;

@Service
public class MachineService {

    private final MachineRepository machineRepository;
    private final UserRepository userRepository;
    private final LocationHubRepository locationHubRepository;
    private final OpenRouteServiceClient orsClient;
    private final double maxRadiusKm;

    public MachineService(
            MachineRepository machineRepository,
            UserRepository userRepository,
            LocationHubRepository locationHubRepository,
            OpenRouteServiceClient orsClient,
            @Value("${agrisync.search.max-radius-km:30}") double maxRadiusKm
    ) {
        this.machineRepository = machineRepository;
        this.userRepository = userRepository;
        this.locationHubRepository = locationHubRepository;
        this.orsClient = orsClient;
        this.maxRadiusKm = maxRadiusKm;
    }

    @Transactional(readOnly = true)
    public List<MachineResponse> findNearby(
            String district,
            Double lat,
            Double lng,
            MachineCategory category,
            String sortBy,
            Double radiusKm
    ) {
        List<Machine> all = category != null
                ? machineRepository.findByCategory(category)
                : machineRepository.findAll();

        double originLat = lat != null ? lat : 16.3067;
        double originLng = lng != null ? lng : 80.4365;
        if (lat == null && lng == null && district != null) {
            LocationHub hub = locationHubRepository.findByDistrictIgnoreCase(district).stream().findFirst().orElse(null);
            if (hub != null) {
                originLat = hub.getLatitude().doubleValue();
                originLng = hub.getLongitude().doubleValue();
            }
        }

        double limitKm = radiusKm != null ? radiusKm : maxRadiusKm;
        var points = all.stream()
                .map(m -> new OpenRouteServiceClient.GeoPoint(m.getId(), m.getLatitude().doubleValue(), m.getLongitude().doubleValue()))
                .toList();
        var matrix = orsClient.getMatrix(originLat, originLng, points);

        List<MachineResponse> filtered = new ArrayList<>();
        for (Machine m : all) {
            var d = matrix.get(m.getId());
            if (d != null && d.distanceKm() <= limitKm) {
                filtered.add(MachineResponse.from(m, d.distanceKm(), d.durationMinutes(), d.source()));
            }
        }

        Comparator<MachineResponse> comparator = switch (sortBy == null ? "distance" : sortBy) {
            case "price" -> Comparator.comparing(MachineResponse::ratePerHour)
                    .thenComparingDouble(r -> r.distanceKm() == null ? 9999 : r.distanceKm());
            case "availability" -> Comparator.comparing(MachineResponse::available).reversed()
                    .thenComparingDouble(r -> r.distanceKm() == null ? 9999 : r.distanceKm());
            default -> Comparator.comparingDouble(r -> r.distanceKm() == null ? 9999 : r.distanceKm());
        };
        filtered.sort(comparator);
        return filtered;
    }

    @Transactional
    public MachineResponse create(Long ownerId, MachineCreateRequest req) {
        User owner = userRepository.findById(ownerId)
                .orElseThrow(() -> new IllegalArgumentException("Owner account not found."));
        LocationHub hub = locationHubRepository.findByDistrictIgnoreCase(req.district())
                .stream().findFirst().orElse(null);

        Machine m = new Machine();
        m.setOwner(owner);
        m.setName(req.name().trim());
        m.setCategory(req.category());
        m.setBrandModel(req.brandModel().trim());
        m.setPowerSpec(req.powerSpec().trim());
        m.setDescription(req.description() == null ? "" : req.description().trim());
        m.setRatePerHour(req.ratePerHour());
        m.setRatePerDay(req.ratePerDay());
        m.setDistrict(req.district().trim());
        m.setVillage(req.village().trim());
        m.setLatitude(hub != null ? hub.getLatitude() : new BigDecimal("16.3067000"));
        m.setLongitude(hub != null ? hub.getLongitude() : new BigDecimal("80.4365000"));
        if (req.blockedDates() != null) {
            m.setBlockedDates(new HashSet<>(req.blockedDates()));
        }
        return MachineResponse.from(machineRepository.save(m), null, null, null);
    }

    @Transactional
    public void delete(Long userId, UserRole role, Long machineId) {
        Machine m = machineRepository.findById(machineId)
                .orElseThrow(() -> new IllegalArgumentException("Machine not found."));
        if (role != UserRole.ADMIN && !m.getOwner().getId().equals(userId)) {
            throw new AccessDeniedException("You can only delete your own machines.");
        }
        machineRepository.delete(m);
    }
}
