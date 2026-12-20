export const AGRISYNC_OPENAPI_SPEC = {
  openapi: '3.0.3',
  info: {
    title: 'AgriSync REST API',
    version: '1.0.0',
    description:
      'Farm machinery rental and shared produce transport platform for smallholder farmers in Andhra Pradesh (Palnadu, Guntur, Kakinada, Konaseema, East Godavari).',
  },
  servers: [
    { url: '/api', description: 'Live preview server API' },
    { url: 'http://localhost:8080/api', description: 'Spring Boot Java 21 local backend' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
  },
  paths: {
    '/auth/register': {
      post: {
        summary: 'Register Farmer, Machinery Owner, or Vehicle Owner',
        requestBody: {
          example: {
            fullName: 'Lakshmi Devi',
            email: 'lakshmi@example.in',
            password: 'StrongPassword@123',
            phone: '9848099887',
            role: 'FARMER',
            district: 'Guntur',
            village: 'Tenali',
          },
        },
        responses: {
          '201': { description: 'Account created with JWT token' },
          '400': { description: 'Validation error or restricted role' },
        },
      },
    },
    '/auth/login': {
      post: {
        summary: 'Authenticate user and issue JWT',
        requestBody: {
          example: { email: 'farmer@agrisync.in', password: '******' },
        },
        responses: {
          '200': { description: 'JWT token and public user profile' },
          '401': { description: 'Invalid credentials' },
        },
      },
    },
    '/machines': {
      get: {
        summary: 'Search nearby machines within 30 km road distance',
        parameters: [
          { name: 'district', in: 'query', schema: { type: 'string' }, example: 'Guntur' },
          { name: 'lat', in: 'query', schema: { type: 'number' }, example: 16.3067 },
          { name: 'lng', in: 'query', schema: { type: 'number' }, example: 80.4365 },
          { name: 'maxKm', in: 'query', schema: { type: 'number' }, example: 30 },
          { name: 'sortBy', in: 'query', schema: { type: 'string', enum: ['distance', 'price', 'availability'] } },
          { name: 'category', in: 'query', schema: { type: 'string' } },
        ],
        responses: {
          '200': { description: 'List of machines sorted by distance, price, or availability' },
        },
      },
      post: {
        summary: 'Create a new machine listing (MACHINERY_OWNER / ADMIN)',
        security: [{ bearerAuth: [] }],
        responses: {
          '201': { description: 'Machine listing created' },
        },
      },
    },
    '/bookings': {
      get: {
        summary: 'List bookings scoped to authenticated user role',
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Role-scoped booking list' } },
      },
      post: {
        summary: 'Request a machinery booking (FARMER)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          example: {
            machineId: 'm-gnt-tractor-1',
            startDate: '2026-12-22',
            deadlineDate: '2026-12-23',
            durationHours: 4,
            rateUnit: 'HOUR',
            notes: 'Ploughing 2 acres',
          },
        },
        responses: { '201': { description: 'Booking created with REQUESTED status' } },
      },
    },
    '/bookings/{id}/status': {
      patch: {
        summary: 'Advance booking workflow or record payment',
        security: [{ bearerAuth: [] }],
        requestBody: {
          example: { status: 'CONFIRMED' },
        },
        responses: { '200': { description: 'Updated booking' } },
      },
    },
    '/bookings/schedule/edf/{machineId}': {
      get: {
        summary: 'Compute Earliest Deadline First schedule for a machine',
        responses: { '200': { description: 'Ordered EDF slots with tardiness analysis' } },
      },
    },
    '/transport/loads': {
      get: {
        summary: 'List produce/input transport loads',
        responses: { '200': { description: 'Transport loads list' } },
      },
      post: {
        summary: 'Submit a new transport load request (FARMER)',
        security: [{ bearerAuth: [] }],
        responses: { '201': { description: 'Load created in PENDING state' } },
      },
    },
    '/transport/optimize': {
      get: {
        summary: 'Group pending loads into vehicles using First Fit Decreasing bin packing',
        parameters: [{ name: 'district', in: 'query', schema: { type: 'string' }, example: 'Guntur' }],
        responses: { '200': { description: 'Packed trips, utilization %, and proportional cost splits' } },
      },
    },
    '/transport/trips/accept': {
      post: {
        summary: 'Accept a grouped FFD trip (VEHICLE_OWNER / ADMIN)',
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Loads assigned to vehicle trip' } },
      },
    },
    '/reviews': {
      post: {
        summary: 'Submit rating and review for a completed booking (FARMER)',
        security: [{ bearerAuth: [] }],
        responses: { '201': { description: 'Review stored and machine average rating updated' } },
      },
    },
    '/admin/overview': {
      get: {
        summary: 'Admin platform summary metrics (ADMIN only)',
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Users, listings, bookings, and payment totals' } },
      },
    },
  },
};
