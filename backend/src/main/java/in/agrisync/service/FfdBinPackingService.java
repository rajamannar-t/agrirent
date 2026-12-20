package in.agrisync.service;

import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * First Fit Decreasing (FFD) bin-packing service that groups multiple farmers' loads
 * into shared vehicle trips and splits trip cost proportionally by weight.
 */
@Service
public class FfdBinPackingService {

    public record LoadItem(Long loadId, Long farmerId, String district, int weightKg) {}

    public record VehicleBin(Long vehicleId, String district, int capacityKg, BigDecimal ratePerTrip) {}

    public record PackedLoad(Long loadId, Long farmerId, int weightKg, BigDecimal shareCost) {}

    public record PackedTrip(Long vehicleId, int capacityKg, int usedKg, double utilizationPercent, List<PackedLoad> loads) {}

    public record OptimizationPlan(List<PackedTrip> trips, List<Long> unassignedLoadIds, int tripsSaved) {}

    public OptimizationPlan pack(List<LoadItem> loads, List<VehicleBin> vehicles) {
        List<LoadItem> sortedLoads = new ArrayList<>(loads);
        sortedLoads.sort(Comparator.comparingInt(LoadItem::weightKg).reversed());

        List<VehicleBin> sortedVehicles = new ArrayList<>(vehicles);
        sortedVehicles.sort(Comparator.comparingInt(VehicleBin::capacityKg));

        class MutableBin {
            final VehicleBin vehicle;
            int usedKg = 0;
            final List<LoadItem> items = new ArrayList<>();

            MutableBin(VehicleBin vehicle) {
                this.vehicle = vehicle;
            }
        }

        List<MutableBin> openBins = new ArrayList<>();
        Set<Long> usedVehicleIds = new HashSet<>();
        List<Long> unassigned = new ArrayList<>();

        for (LoadItem load : sortedLoads) {
            MutableBin fit = openBins.stream()
                    .filter(b -> b.vehicle.district().equalsIgnoreCase(load.district())
                            && (b.vehicle.capacityKg() - b.usedKg) >= load.weightKg())
                    .findFirst()
                    .orElse(null);

            if (fit != null) {
                fit.items.add(load);
                fit.usedKg += load.weightKg();
                continue;
            }

            VehicleBin nextVehicle = sortedVehicles.stream()
                    .filter(v -> v.district().equalsIgnoreCase(load.district())
                            && v.capacityKg() >= load.weightKg()
                            && !usedVehicleIds.contains(v.vehicleId()))
                    .findFirst()
                    .orElse(null);

            if (nextVehicle == null) {
                unassigned.add(load.loadId());
                continue;
            }

            usedVehicleIds.add(nextVehicle.vehicleId());
            MutableBin newBin = new MutableBin(nextVehicle);
            newBin.items.add(load);
            newBin.usedKg = load.weightKg();
            openBins.add(newBin);
        }

        List<PackedTrip> trips = new ArrayList<>();
        int totalPacked = 0;

        for (MutableBin bin : openBins) {
            totalPacked += bin.items.size();
            List<PackedLoad> packedLoads = new ArrayList<>();
            for (LoadItem item : bin.items) {
                BigDecimal ratio = BigDecimal.valueOf(item.weightKg())
                        .divide(BigDecimal.valueOf(bin.usedKg), 6, RoundingMode.HALF_UP);
                BigDecimal share = bin.vehicle.ratePerTrip().multiply(ratio).setScale(0, RoundingMode.HALF_UP);
                packedLoads.add(new PackedLoad(item.loadId(), item.farmerId(), item.weightKg(), share));
            }
            double util = Math.round((bin.usedKg * 1000.0) / bin.vehicle.capacityKg()) / 10.0;
            trips.add(new PackedTrip(bin.vehicle.vehicleId(), bin.vehicle.capacityKg(), bin.usedKg, util, packedLoads));
        }

        return new OptimizationPlan(trips, unassigned, Math.max(0, totalPacked - trips.size()));
    }
}
