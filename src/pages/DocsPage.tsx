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
        parameters?: Array<{ name: string; in: string; example?: unknown }>;
        requestBody?: { example?: unknown };
        responses?: Record<string, { description: string }>;
      }
    >
  >;
}

const FOLDER_STRUCTURE = `agrisync/
├── backend/                          # Java 21 + Spring Boot + MySQL (VS Code ready)
│   ├── pom.xml
│   └── src/
│       ├── main/resources/
│       │   ├── application.properties  # DB, JWT, OpenRouteService placeholders
│       │   └── db/migration/
│       │       ├── V1__init.sql        # Full relational MySQL 8 schema
│       │       └── V2__seed_ap_locations.sql
│       ├── main/java/in/agrisync/
│       │   ├── config/SecurityConfig.java
│       │   ├── exception/GlobalExceptionHandler.java
│       │   └── service/
│       │       ├── EdfSchedulerService.java
│       │       └── FfdBinPackingService.java
│       └── test/java/in/agrisync/service/
│           └── AlgorithmServicesTest.java
├── server.ts                         # Live Express API (port 3000)
└── src/                              # React + Vite + Tailwind + Axios + Router
    ├── shared/algorithms.ts          # Tested EDF & FFD pure modules
    ├── shared/algorithms.test.ts
    └── pages/                        # Role dashboards, Nearby search, Transport, Docs`;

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
        <h1 className="text-3xl font-bold text-[#14231A]">REST API & Architecture</h1>
        <p className="text-sm sm:text-base text-[#4A5A50] mt-2">
          Live OpenAPI 3.0 contract and full Spring Boot Java 21 + Flyway MySQL project deliverables included in this repository.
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
        <h2 className="text-lg font-bold text-[#14231A]">Spring Boot local run guide</h2>
        <ol className="mt-3 space-y-2 text-sm text-[#4A5A50] list-decimal list-inside">
          <li>Open the project folder in VS Code with the Java Extension Pack installed.</li>
          <li>Configure environment variables matching <code className="font-mono text-xs">backend/src/main/resources/application.properties</code>.</li>
          <li>Start MySQL 8 — Flyway automatically runs <code className="font-mono text-xs">V1__init.sql</code> and <code className="font-mono text-xs">V2__seed_ap_locations.sql</code>.</li>
          <li>Run <code className="font-mono text-xs">cd backend && mvn test && mvn spring-boot:run</code> to launch Swagger UI on port 8080.</li>
        </ol>
      </section>
    </div>
  );
}
