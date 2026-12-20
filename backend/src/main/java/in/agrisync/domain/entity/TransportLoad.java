package in.agrisync.domain.entity;

import in.agrisync.domain.enums.TransportLoadStatus;
import jakarta.persistence.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

@Entity
@Table(name = "transport_loads")
public class TransportLoad {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "farmer_id", nullable = false)
    private User farmer;

    @Column(nullable = false, length = 140)
    private String commodity;

    @Column(name = "weight_kg", nullable = false)
    private int weightKg;

    @Column(name = "pickup_district", nullable = false, length = 64)
    private String pickupDistrict;

    @Column(name = "pickup_village", nullable = false, length = 120)
    private String pickupVillage;

    @Column(name = "drop_market", nullable = false, length = 160)
    private String dropMarket;

    @Column(name = "needed_by_date", nullable = false)
    private LocalDate neededByDate;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private TransportLoadStatus status = TransportLoadStatus.PENDING;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "assigned_vehicle_id")
    private Vehicle assignedVehicle;

    @Column(name = "assigned_trip_code", length = 64)
    private String assignedTripCode;

    @Column(name = "estimated_share_cost", precision = 10, scale = 2)
    private BigDecimal estimatedShareCost;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    public Long getId() { return id; }
    public User getFarmer() { return farmer; }
    public void setFarmer(User farmer) { this.farmer = farmer; }
    public String getCommodity() { return commodity; }
    public void setCommodity(String commodity) { this.commodity = commodity; }
    public int getWeightKg() { return weightKg; }
    public void setWeightKg(int weightKg) { this.weightKg = weightKg; }
    public String getPickupDistrict() { return pickupDistrict; }
    public void setPickupDistrict(String pickupDistrict) { this.pickupDistrict = pickupDistrict; }
    public String getPickupVillage() { return pickupVillage; }
    public void setPickupVillage(String pickupVillage) { this.pickupVillage = pickupVillage; }
    public String getDropMarket() { return dropMarket; }
    public void setDropMarket(String dropMarket) { this.dropMarket = dropMarket; }
    public LocalDate getNeededByDate() { return neededByDate; }
    public void setNeededByDate(LocalDate neededByDate) { this.neededByDate = neededByDate; }
    public TransportLoadStatus getStatus() { return status; }
    public void setStatus(TransportLoadStatus status) { this.status = status; }
    public Vehicle getAssignedVehicle() { return assignedVehicle; }
    public void setAssignedVehicle(Vehicle assignedVehicle) { this.assignedVehicle = assignedVehicle; }
    public String getAssignedTripCode() { return assignedTripCode; }
    public void setAssignedTripCode(String assignedTripCode) { this.assignedTripCode = assignedTripCode; }
    public BigDecimal getEstimatedShareCost() { return estimatedShareCost; }
    public void setEstimatedShareCost(BigDecimal estimatedShareCost) { this.estimatedShareCost = estimatedShareCost; }
    public Instant getCreatedAt() { return createdAt; }
}
