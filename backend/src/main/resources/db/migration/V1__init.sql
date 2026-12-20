-- AgriSync V1 Initial Schema (MySQL 8.x)

CREATE TABLE users (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    full_name VARCHAR(120) NOT NULL,
    email VARCHAR(160) NOT NULL UNIQUE,
    phone VARCHAR(20) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role ENUM('FARMER', 'MACHINERY_OWNER', 'VEHICLE_OWNER', 'ADMIN') NOT NULL,
    district VARCHAR(64) NOT NULL,
    village VARCHAR(120) NOT NULL,
    latitude DECIMAL(10, 7) NOT NULL,
    longitude DECIMAL(10, 7) NOT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_users_role_district (role, district)
);

CREATE TABLE location_hubs (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    district VARCHAR(64) NOT NULL,
    mandal VARCHAR(100) NOT NULL,
    latitude DECIMAL(10, 7) NOT NULL,
    longitude DECIMAL(10, 7) NOT NULL,
    UNIQUE KEY uk_hub_name_district (name, district)
);

CREATE TABLE machines (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    owner_id BIGINT NOT NULL,
    name VARCHAR(160) NOT NULL,
    category ENUM('TRACTOR', 'HARVESTER', 'ROTAVATOR', 'SPRAYER', 'PLANTER', 'THRESHER') NOT NULL,
    brand_model VARCHAR(120) NOT NULL,
    power_spec VARCHAR(120) NOT NULL,
    description TEXT,
    rate_per_hour DECIMAL(10, 2) NOT NULL,
    rate_per_day DECIMAL(10, 2) NOT NULL,
    available BOOLEAN NOT NULL DEFAULT TRUE,
    district VARCHAR(64) NOT NULL,
    village VARCHAR(120) NOT NULL,
    latitude DECIMAL(10, 7) NOT NULL,
    longitude DECIMAL(10, 7) NOT NULL,
    avg_rating DECIMAL(3, 2) NOT NULL DEFAULT 0.00,
    review_count INT NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_machines_owner FOREIGN KEY (owner_id) REFERENCES users(id),
    INDEX idx_machines_geo (district, category, available)
);

CREATE TABLE machine_blocked_dates (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    machine_id BIGINT NOT NULL,
    blocked_date DATE NOT NULL,
    reason VARCHAR(160),
    UNIQUE KEY uk_machine_blocked_date (machine_id, blocked_date),
    CONSTRAINT fk_blocked_machine FOREIGN KEY (machine_id) REFERENCES machines(id) ON DELETE CASCADE
);

CREATE TABLE bookings (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    machine_id BIGINT NOT NULL,
    farmer_id BIGINT NOT NULL,
    owner_id BIGINT NOT NULL,
    start_date DATE NOT NULL,
    deadline_date DATE NOT NULL,
    duration_hours INT NOT NULL,
    rate_unit ENUM('HOUR', 'DAY') NOT NULL,
    unit_rate DECIMAL(10, 2) NOT NULL,
    total_amount DECIMAL(10, 2) NOT NULL,
    notes VARCHAR(500),
    status ENUM('REQUESTED', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'PAYMENT_RECORDED', 'CANCELLED') NOT NULL DEFAULT 'REQUESTED',
    payment_method ENUM('CASH', 'UPI', 'BANK_TRANSFER'),
    payment_reference VARCHAR(120),
    payment_recorded_at TIMESTAMP NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_booking_machine FOREIGN KEY (machine_id) REFERENCES machines(id),
    CONSTRAINT fk_booking_farmer FOREIGN KEY (farmer_id) REFERENCES users(id),
    CONSTRAINT fk_booking_owner FOREIGN KEY (owner_id) REFERENCES users(id),
    INDEX idx_bookings_edf (machine_id, status, deadline_date)
);

CREATE TABLE vehicles (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    owner_id BIGINT NOT NULL,
    name VARCHAR(120) NOT NULL,
    registration_number VARCHAR(32) NOT NULL UNIQUE,
    type ENUM('MINI_TRUCK', 'TRACTOR_TROLLEY', 'PICKUP_VAN', 'LORRY') NOT NULL,
    capacity_kg INT NOT NULL,
    rate_per_trip DECIMAL(10, 2) NOT NULL,
    rate_per_km DECIMAL(10, 2) NOT NULL,
    available BOOLEAN NOT NULL DEFAULT TRUE,
    district VARCHAR(64) NOT NULL,
    village VARCHAR(120) NOT NULL,
    latitude DECIMAL(10, 7) NOT NULL,
    longitude DECIMAL(10, 7) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_vehicles_owner FOREIGN KEY (owner_id) REFERENCES users(id)
);

CREATE TABLE transport_loads (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    farmer_id BIGINT NOT NULL,
    commodity VARCHAR(140) NOT NULL,
    weight_kg INT NOT NULL,
    pickup_district VARCHAR(64) NOT NULL,
    pickup_village VARCHAR(120) NOT NULL,
    drop_market VARCHAR(160) NOT NULL,
    needed_by_date DATE NOT NULL,
    status ENUM('PENDING', 'ASSIGNED', 'IN_TRANSIT', 'DELIVERED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
    assigned_vehicle_id BIGINT NULL,
    assigned_trip_code VARCHAR(64) NULL,
    estimated_share_cost DECIMAL(10, 2) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_load_farmer FOREIGN KEY (farmer_id) REFERENCES users(id),
    CONSTRAINT fk_load_vehicle FOREIGN KEY (assigned_vehicle_id) REFERENCES vehicles(id),
    INDEX idx_loads_ffd (pickup_district, status, weight_kg DESC)
);

CREATE TABLE reviews (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    booking_id BIGINT NOT NULL UNIQUE,
    machine_id BIGINT NOT NULL,
    farmer_id BIGINT NOT NULL,
    rating TINYINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment VARCHAR(600),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_review_booking FOREIGN KEY (booking_id) REFERENCES bookings(id),
    CONSTRAINT fk_review_machine FOREIGN KEY (machine_id) REFERENCES machines(id),
    CONSTRAINT fk_review_farmer FOREIGN KEY (farmer_id) REFERENCES users(id)
);
