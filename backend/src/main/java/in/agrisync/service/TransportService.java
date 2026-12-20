package in.agrisync.service;

import in.agrisync.domain.entity.LocationHub;
import in.agrisync.domain.entity.TransportLoad;
import in.agrisync.domain.entity.User;
import in.agrisync.domain.entity.Vehicle;
import in.agrisync.domain.enums.TransportLoadStatus;
import in.agrisync.domain.enums.UserRole;
import in.agrisync.dto.TransportDtos.*;
import in.agrisync.repository.LocationHubRepository;
import in.agrisync.repository.TransportLoadRepository;
import in.agrisync.repository.UserRepository;
import in.agrisync.repository.VehicleRepository;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;

@Service
public class TransportService {

    private final VehicleRepository vehicleRepository;
    private final TransportLoadRepository loadRepository;
    private final UserRepository userRepository;
    private final LocationHubRepository hubRepository;
    private final FfdBinPackingService ffdService;

    public TransportService(
            VehicleRepository vehicleRepository,
            TransportLoadRepository loadRepository,
            UserRepository userRepository,
            LocationHubRepository hubRepository,
            FfdBinPackingService ffdService
    ) {
        this.vehicleRepository = vehicleRepository;
        this.loadRepository = loadRepository;
        this.userRepository = userRepository;
        this.hubRepository = hubRepository;
        this.ffdService = ffdService;
    }

    @Transactional
    public Vehicle createVehicle(Long ownerId, CreateVehicleRequest req) {
        User owner = userRepository.findById(ownerId)
                .orElseThrow(() -> new IllegalArgumentException("Owner account not found."));
        LocationHub hub = hubRepository.findByDistrictIgnoreCase(req.district()).stream().findFirst().orElse(null);

        Vehicle v = new Vehicle();
        v.setOwner(owner);
        v.setName(req.name().trim());
        v.setRegistrationNumber(req.registrationNumber().trim().toUpperCase());
        v.setType(req.type());
        v.setCapacityKg(req.capacityKg());
        v.setRatePerTrip(req.ratePerTrip());
        v.setRatePerKm(req.ratePerKm());
        v.setDistrict(req.district().trim());
        v.setVillage(req.village().trim());
        v.setLatitude(hub != null ? hub.getLatitude() : new BigDecimal("16.3067000"));
        v.setLongitude(hub != null ? hub.getLongitude() : new BigDecimal("80.4365000"));
        return vehicleRepository.save(v);
    }

    @Transactional
    public TransportLoad createLoad(Long farmerId, CreateLoadRequest req) {
        User farmer = userRepository.findById(farmerId)
                .orElseThrow(() -> new IllegalArgumentException("Farmer account not found."));
        TransportLoad load = new TransportLoad();
        load.setFarmer(farmer);
        load.setCommodity(req.commodity().trim());
        load.setWeightKg(req.weightKg());
        load.setPickupDistrict(req.pickupDistrict().trim());
        load.setPickupVillage(req.pickupVillage().trim());
        load.setDropMarket(req.dropMarket().trim());
        load.setNeededByDate(req.neededByDate());
        load.setStatus(TransportLoadStatus.PENDING);
        return loadRepository.save(load);
    }

    @Transactional(readOnly = true)
    public FfdBinPackingService.OptimizationPlan optimize(String district) {
        boolean all = district == null || district.isBlank() || district.equalsIgnoreCase("All");
        List<TransportLoadStatus> activeStatuses = List.of(TransportLoadStatus.PENDING, TransportLoadStatus.ASSIGNED);
        List<TransportLoad> loads = all
                ? loadRepository.findByStatusIn(activeStatuses)
                : loadRepository.findByPickupDistrictIgnoreCaseAndStatusIn(district, activeStatuses);
        List<Vehicle> vehicles = all
                ? vehicleRepository.findByAvailableTrue()
                : vehicleRepository.findByDistrictIgnoreCaseAndAvailableTrue(district);

        var loadItems = loads.stream()
                .map(l -> new FfdBinPackingService.LoadItem(l.getId(), l.getFarmer().getId(), l.getPickupDistrict(), l.getWeightKg()))
                .toList();
        var vehicleBins = vehicles.stream()
                .map(v -> new FfdBinPackingService.VehicleBin(v.getId(), v.getDistrict(), v.getCapacityKg(), v.getRatePerTrip()))
                .toList();
        return ffdService.pack(loadItems, vehicleBins);
    }

    @Transactional
    public void acceptTrip(Long actorId, UserRole role, AcceptTripRequest req) {
        Vehicle vehicle = vehicleRepository.findById(req.vehicleId())
                .orElseThrow(() -> new IllegalArgumentException("Vehicle not found."));
        if (role != UserRole.ADMIN && !vehicle.getOwner().getId().equals(actorId)) {
            throw new AccessDeniedException("You can only accept trips for your own vehicle.");
        }
        List<TransportLoad> loads = loadRepository.findAllById(req.loadIds());
        int totalWeight = loads.stream().mapToInt(TransportLoad::getWeightKg).sum();
        if (totalWeight > vehicle.getCapacityKg()) {
            throw new IllegalStateException("Combined weight exceeds vehicle capacity.");
        }
        String code = (req.tripCode() == null || req.tripCode().isBlank())
                ? "TRIP-" + System.currentTimeMillis()
                : req.tripCode().trim();
        for (TransportLoad load : loads) {
            load.setStatus(TransportLoadStatus.ASSIGNED);
            load.setAssignedVehicle(vehicle);
            load.setAssignedTripCode(code);
            BigDecimal share = vehicle.getRatePerTrip()
                    .multiply(BigDecimal.valueOf(load.getWeightKg()))
                    .divide(BigDecimal.valueOf(Math.max(1, totalWeight)), 0, RoundingMode.HALF_UP);
            load.setEstimatedShareCost(share);
        }
        loadRepository.saveAll(loads);
    }
}
