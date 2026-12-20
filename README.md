# AgriSync

Pay-per-use farm machinery rental and shared produce transport platform built for smallholder farmers in Andhra Pradesh (**Palnadu, Guntur, Kakinada, Konaseema, East Godavari**).

## Folder Structure

```text
agrisync/
├── server.ts                         # Live Express + Vite full-stack API server (port 3000)
├── src/
│   ├── shared/
│   │   ├── types.ts                  # Shared TypeScript domain contracts
│   │   ├── locations.ts              # AP districts, mandals, road-distance fallback
│   │   ├── algorithms.ts             # Pure EDF Scheduler, FFD Bin Packing & 30 km filter
│   │   └── algorithms.test.ts        # Node test suite for core algorithms
│   ├── server/
│   │   ├── seedData.ts               # Seeded AP farmers, machines, vehicles & loads
│   │   ├── store.ts                  # Scrypt password hashing, HMAC JWT & JSON store
│   │   └── openapi.ts                # OpenAPI 3.0 spec served at /api/docs/openapi
│   ├── lib/api.ts                    # Axios client with in-memory Bearer token header
│   ├── context/AuthContext.tsx       # React Auth & role routing provider
│   ├── components/                   # Reusable header, cards, calendar & status helpers
│   └── pages/                        # Marketplace, Machine Detail, Transport, Schedule, Dashboards, Docs
└── backend/                          # Java 21 Spring Boot + Flyway MySQL project for VS Code
    ├── pom.xml
    └── src/
        ├── main/resources/
        │   ├── application.properties
        │   └── db/migration/
        │       ├── V1__init.sql
        │       └── V2__seed_ap_locations.sql
        ├── main/java/in/agrisync/
        │   ├── config/SecurityConfig.java
        │   ├── exception/GlobalExceptionHandler.java
        │   └── service/
        │       ├── EdfSchedulerService.java
        │       └── FfdBinPackingService.java
        └── test/java/in/agrisync/service/
            └── AlgorithmServicesTest.java
```

## Running the Spring Boot Backend in VS Code

1. Start MySQL 8 and create database `agrisync`.
2. Export environment variables (`DB_USERNAME`, `DB_PASSWORD`, `JWT_SECRET`, `OPENROUTESERVICE_API_KEY`).
3. Run:

```bash
cd backend
mvn test
mvn spring-boot:run
```

Swagger UI will be available at `http://localhost:8080/swagger-ui.html`.
