-- AgriSync V3: Production integrity constraints and lookup indexes

ALTER TABLE machines
    ADD CONSTRAINT chk_machine_rates_positive CHECK (rate_per_hour > 0 AND rate_per_day > 0),
    ADD INDEX idx_machines_owner (owner_id);

ALTER TABLE bookings
    ADD CONSTRAINT chk_booking_dates CHECK (deadline_date >= start_date),
    ADD CONSTRAINT chk_booking_duration_positive CHECK (duration_hours > 0),
    ADD CONSTRAINT chk_booking_total_positive CHECK (total_amount > 0),
    ADD INDEX idx_bookings_farmer_created (farmer_id, created_at DESC),
    ADD INDEX idx_bookings_owner_status (owner_id, status);

ALTER TABLE vehicles
    ADD CONSTRAINT chk_vehicle_capacity_positive CHECK (capacity_kg > 0),
    ADD CONSTRAINT chk_vehicle_rate_positive CHECK (rate_per_trip > 0),
    ADD INDEX idx_vehicles_district_avail (district, available);

ALTER TABLE transport_loads
    ADD CONSTRAINT chk_load_weight_positive CHECK (weight_kg > 0),
    ADD INDEX idx_loads_farmer (farmer_id, status);
