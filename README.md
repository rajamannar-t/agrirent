# AgriSync

Production-structured farm machinery rental and shared produce transport platform for smallholder farmers in Andhra Pradesh (**Palnadu, Guntur, Kakinada, Konaseema, East Godavari**).

## Project Architecture

```text
agrisync/
├── frontend/                               # Standalone React + Vite + Tailwind CSS app
│   ├── index.html
│   ├── package.json                        # Run independently in VS Code
│   ├── tsconfig.json
│   ├── vite.config.ts                      # Proxies /api -> http://localhost:8080
│   └── src/
│       ├── shared/                         # Shared domain types & unit-tested algorithms
│       │   ├── types.ts
│       │   ├── locations.ts                # AP hubs & calibrated road-distance fallback
│       │   ├── algorithms.ts               # EDF Scheduler, FFD Bin Packing, 30 km filter
│       │   └── algorithms.test.ts          # node:test unit tests
│       ├── assets/images/                  # Machine & transport photography
│       ├── lib/api.ts                      # Axios instance with in-memory Bearer token
│       ├── context/AuthContext.tsx         # Role-aware auth state
│       ├── components/                     # Layout, MachineCard, AvailabilityCalendar, ProtectedRoute
│       └── pages/                          # Home, Machines, Detail, Transport, Schedule, Dashboards, Docs
├── backend/                                # All backend code in one folder
│   ├── pom.xml                             # Java 21 Spring Boot + MySQL backend (VS Code ready)
│   ├── docker-compose.yml                  # MySQL 8.4 container with healthcheck
│   ├── src/
│   │   ├── main/resources/
│   │   │   ├── application.properties      # Dev profile placeholders
│   │   │   ├── application-prod.properties # Strict production profile
│   │   │   └── db/migration/
│   │   │       ├── V1__init.sql
│   │   │       ├── V2__seed_ap_locations.sql
│   │   │       └── V3__add_audit_and_constraints.sql
│   │   ├── main/java/in/agrisync/
│   │   │   ├── AgriSyncApplication.java
│   │   │   ├── config/                     # SecurityConfig, OpenApiConfig, AdminBootstrapRunner
│   │   │   ├── security/                   # JwtService, JwtAuthenticationFilter
│   │   │   ├── domain/enums/               # UserRole, MachineCategory, VehicleType, BookingStatus, ...
│   │   │   ├── domain/entity/              # User, LocationHub, Machine, Booking, Vehicle, TransportLoad, Review
│   │   │   ├── repository/                 # Spring Data JPA repositories
│   │   │   ├── dto/                        # Validated Java record DTOs
│   │   │   ├── service/                    # Auth, Machine, Booking, Transport, OpenRouteService, EDF, FFD
│   │   │   ├── controller/                 # REST controllers with @PreAuthorize RBAC
│   │   │   └── exception/GlobalExceptionHandler.java
│   │   └── test/java/in/agrisync/service/AlgorithmServicesTest.java
│   └── preview-server/                     # Node/Express API mirroring Spring Boot for live preview
│       ├── server.ts                       # Express + Vite host bootstrap (port 3000)
│       ├── config/env.ts                   # Centralized env configuration
│       ├── middleware/                     # auth.ts (JWT/RBAC), rateLimit.ts, errorHandler.ts
│       ├── services/distanceService.ts     # OpenRouteService matrix client
│       ├── routes/                         # authRoutes, machineRoutes, bookingRoutes, transportRoutes, adminRoutes
│       ├── store.ts                        # Scrypt hashing, HMAC-SHA256 JWT, atomic persistence
│       └── openapi.ts                      # OpenAPI 3.0 specification
├── package.json                            # Root host config for preview runtime
├── vite.config.ts                          # Root Vite config pointing to frontend/
└── tsconfig.json
```

## Running the Spring Boot + MySQL Stack (VS Code)

1. Start MySQL 8.4:

```bash
cd backend
export DB_USERNAME=agrisync
export DB_PASSWORD="<strong-db-password>"
export MYSQL_ROOT_PASSWORD="<strong-root-password>"
docker compose up -d
```

2. Export application secrets:

```bash
export DB_URL="jdbc:mysql://localhost:3306/agrisync?serverTimezone=Asia/Kolkata"
export JWT_SECRET="<random-32-plus-byte-secret>"
export ADMIN_INITIAL_PASSWORD="<strong-admin-password>"
export OPENROUTESERVICE_API_KEY="<your-ors-key>"
```

3. Test & run:

```bash
mvn test
mvn spring-boot:run
```

4. Run the standalone React frontend (in a separate terminal):

```bash
cd frontend
npm install
npm run dev
```

Frontend algorithm unit tests can be run directly with:

```bash
npx tsx --test frontend/src/shared/algorithms.test.ts
```

## Core REST Endpoints

| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Health check |
| `POST` | `/api/auth/register` | Public | Register Farmer, Machinery Owner, or Vehicle Owner |
| `POST` | `/api/auth/login` | Public | Authenticate and issue JWT |
| `GET` | `/api/locations` | Public | List AP hubs (Palnadu, Guntur, Kakinada, Konaseema, East Godavari) |
| `GET` | `/api/machines` | Public | Search within 30 km road distance (`distance`, `price`, `availability`) |
| `POST` | `/api/machines` | Owner / Admin | Create machine listing |
| `DELETE` | `/api/machines/{id}` | Owner / Admin | Delete own listing |
| `GET` | `/api/bookings` | Authenticated | Role-scoped bookings with global EDF queue rank |
| `GET` | `/api/bookings/schedule/edf/{machineId}` | Public | Earliest Deadline First schedule |
| `POST` | `/api/bookings` | Farmer / Admin | Request machinery booking |
| `PATCH` | `/api/bookings/{id}/status` | Owner / Farmer / Admin | Confirm, start, complete, record payment, or cancel |
| `GET` | `/api/transport/optimize` | Public | First Fit Decreasing shared trip optimization |
| `POST` | `/api/transport/loads` | Farmer / Admin | Submit produce/input load request |
| `POST` | `/api/transport/trips/accept` | Vehicle Owner / Admin | Accept grouped FFD trip |
| `POST` | `/api/reviews` | Farmer / Admin | Rate completed booking |
| `GET` | `/api/admin/overview` | Admin | Users, listings, bookings, revenue & FFD savings |
| `PATCH` | `/api/admin/users/{id}/toggle` | Admin | Activate / disable account |
