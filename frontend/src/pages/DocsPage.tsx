import { useEffect, useState } from 'react';
import { api } from '../lib/api';

interface OpenApiSpec {
  info: { title: string; version: string; description: string };
  paths: Record<
    string,
    Record<
      string,
      {
        summary: string;
        requestBody?: { example?: unknown };
      }
    >
  >;
}

const FOLDER_STRUCTURE = `agrisync/
├── frontend/                               # Standalone React + Vite + Tailwind CSS app
│   ├── index.html
│   ├── package.json                        # Run independently in VS Code
│   ├── tsconfig.json
│   ├── vite.config.ts                      # Proxies /api -> http://localhost:8080
│   └── src/
│       ├── shared/                         # Pure domain contracts & unit-tested algorithms
│       │   ├── types.ts
│       │   ├── locations.ts                # AP hubs (Palnadu, Guntur, Kakinada, Konaseema, East Godavari)
│       │   ├── algorithms.ts               # EDF Scheduler, FFD Bin Packing, 30 km filter
│       │   └── algorithms.test.ts          # node:test unit tests
│       ├── assets/images/                  # Generated farm machinery & transport photography
│       ├── lib/api.ts                      # Axios client with in-memory Bearer token
│       ├── context/AuthContext.tsx
│       ├── components/                     # Layout, MachineCard, AvailabilityCalendar, ProtectedRoute
│       └── pages/                          # Home, Machines, Detail, Transport, Schedule, Dashboards
├── backend/                                # All backend code in one folder
│   ├── pom.xml                             # Java 21 Spring Boot + MySQL (VS Code ready)
│   ├── docker-compose.yml                  # MySQL 8.4 + healthcheck
│   ├── src/
│   │   ├── main/resources/
│   │   │   ├── application.properties      # Dev env placeholders
│   │   │   ├── application-prod.properties # Strict prod profile
│   │   │   └── db/migration/
│   │   │       ├── V1__init.sql
│   │   │       ├── V2__seed_ap_locations.sql
│   │   │       └── V3__add_audit_and_constraints.sql
│   │   ├── main/java/in/agrisync/
│   │   │   ├── AgriSyncApplication.java
│   │   │   ├── config/                     # SecurityConfig, OpenApiConfig, AdminBootstrapRunner
│   │   │   ├── security/                   # JwtService, JwtAuthenticationFilter
│   │   │   ├── domain/enums/               # UserRole, MachineCategory, BookingStatus, ...
│   │   │   ├── domain/entity/              # User, LocationHub, Machine, Booking, Vehicle, Load, Review
│   │   │   ├── repository/                 # Spring Data JPA repositories
│   │   │   ├── dto/                        # Validated Java record DTOs
│   │   │   ├── service/                    # Auth, Machine, Booking, Transport, ORS, EDF, FFD
│   │   │   ├── controller/                 # REST controllers with @PreAuthorize RBAC
│   │   │   └── exception/GlobalExceptionHandler.java
│   │   └── test/java/in/agrisync/service/AlgorithmServicesTest.java
│   └── preview-server/                     # Node/Express API mirroring Spring Boot for live preview
│       ├── server.ts                       # Express + Vite host bootstrap (port 3000)
│       ├── config/env.ts                   # Centralized env configuration
│       ├── middleware/                     # JWT auth, RBAC, rate limit, sanitized error handler
│       ├── services/distanceService.ts     # OpenRouteService matrix client + road fallback
│       ├── routes/                         # auth, machines, bookings, transport, reviews, admin
│       ├── store.ts                        # Scrypt hashing, HMAC-SHA256 JWT, atomic JSON store
│       └── openapi.ts                      # OpenAPI 3.0 spec
├── package.json                            # Root host config for preview runtime
├── vite.config.ts                          # Root Vite config pointing to frontend/
└── tsconfig.json`;

export function DocsPage() {
  const [spec, setSpec] = useState<OpenApiSpec | null>(null);

  useEffect(() => {
    api
      .get<OpenApiSpec>('/docs/openapi')
      .then(({ data }) => setSpec(data))
      .catch(() => setSpec(null));
  }, []);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-10">
      <div className="pb-6 border-b border-[#E1E6DE]">
        <h1 className="text-3xl font-bold text-[#14231A]">Architecture & REST API</h1>
        <p className="text-sm sm:text-base text-[#4A5A50] mt-2">
          Production-layered folder structure, Flyway MySQL migrations, Spring Boot Java 21 backend, and live OpenAPI 3.0 endpoints.
        </p>
      </div>

      <section>
        <h2 className="text-xl font-bold text-[#14231A] mb-4">Project structure</h2>
        <pre className="p-5 bg-[#14231A] text-[#E6ECE7] rounded-xl text-xs font-mono overflow-x-auto leading-relaxed">
          {FOLDER_STRUCTURE}
        </pre>
      </section>

      <section>
        <h2 className="text-xl font-bold text-[#14231A] mb-4">REST endpoints</h2>
        {!spec ? (
          <div className="h-40 bg-white border border-[#E1E6DE] rounded-xl animate-pulse" />
        ) : (
          <div className="space-y-3">
            {Object.entries(spec.paths).map(([path, methods]) =>
              Object.entries(methods).map(([method, detail]) => (
                <article
                  key={`${method}-${path}`}
                  className="bg-white border border-[#E1E6DE] rounded-xl p-4 sm:p-5"
                >
                  <div className="flex flex-wrap items-baseline gap-2.5">
                    <span className="font-mono text-xs font-semibold uppercase text-[#1E5C3A]">
                      {method}
                    </span>
                    <code className="font-mono text-sm font-semibold text-[#14231A]">
                      /api{path}
                    </code>
                    <span className="text-sm text-[#4A5A50]">— {detail.summary}</span>
                  </div>
                  {detail.requestBody?.example !== undefined && (
                    <pre className="mt-3 p-3 bg-[#F4F6F3] rounded-lg text-xs font-mono overflow-x-auto text-[#1F3126]">
                      {JSON.stringify(detail.requestBody.example, null, 2)}
                    </pre>
                  )}
                </article>
              )),
            )}
          </div>
        )}
      </section>

      <section className="bg-white border border-[#E1E6DE] rounded-xl p-5 sm:p-6">
        <h2 className="text-lg font-bold text-[#14231A]">Running the production Spring Boot stack in VS Code</h2>
        <ol className="mt-3 space-y-2 text-sm text-[#4A5A50] list-decimal list-inside">
          <li>Start MySQL 8.4 using <code className="font-mono text-xs">cd backend && docker compose up -d</code>.</li>
          <li>Export <code className="font-mono text-xs">DB_USERNAME</code>, <code className="font-mono text-xs">DB_PASSWORD</code>, <code className="font-mono text-xs">JWT_SECRET</code> (32+ bytes), <code className="font-mono text-xs">ADMIN_INITIAL_PASSWORD</code>, and <code className="font-mono text-xs">OPENROUTESERVICE_API_KEY</code>.</li>
          <li>Run <code className="font-mono text-xs">cd backend && mvn test && SPRING_PROFILES_ACTIVE=prod mvn spring-boot:run</code> — Flyway automatically applies V1, V2, and V3 migrations.</li>
          <li>In a second terminal, start the React frontend using <code className="font-mono text-xs">cd frontend && npm install && npm run dev</code> (proxies <code className="font-mono text-xs">/api</code> to port 8080).</li>
        </ol>
      </section>
    </div>
  );
}
