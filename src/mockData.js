/**
 * mockData.js
 * -----------
 * All demonstration data lives here.
 * When Supabase is added later, replace these arrays with API calls.
 * Nothing else in the app needs to change.
 */

// ─── Clinics ────────────────────────────────────────────────────────────────
// Each clinic has an id, name, place, and an array of doctors.
export const CLINICS = [
  {
    id: 'c1',
    name: 'Sunrise Health Clinic',
    place: 'Koramangala, Bengaluru',
    mobile: '9800010001',   // Demo number — not a real contact
    doctors: [
      { id: 'd1', name: 'Dr. Priya Sharma', specialisation: 'General Physician' },
      { id: 'd2', name: 'Dr. Arun Mehta',   specialisation: 'Paediatrician' },
    ],
  },
  {
    id: 'c2',
    name: 'City Care Medical Centre',
    place: 'Indiranagar, Bengaluru',
    mobile: '9800020002',   // Demo number — not a real contact
    doctors: [
      { id: 'd3', name: 'Dr. Kavitha Nair', specialisation: 'General Physician' },
    ],
  },
  {
    id: 'c3',
    name: 'Green Valley Clinic',
    place: 'HSR Layout, Bengaluru',
    mobile: '9800030003',   // Demo number — not a real contact
    doctors: [
      { id: 'd4', name: 'Dr. Suresh Babu',    specialisation: 'General Physician' },
      { id: 'd5', name: 'Dr. Meena Pillai',   specialisation: 'Gynaecologist' },
      { id: 'd6', name: 'Dr. Ravi Chandran',  specialisation: 'Orthopaedic Surgeon' },
    ],
  },
  {
    id: 'c4',
    name: 'Wellness Point Clinic',
    place: 'Jayanagar, Bengaluru',
    mobile: '9800040004',   // Demo number — not a real contact
    doctors: [
      { id: 'd7', name: 'Dr. Anjali Reddy', specialisation: 'General Physician' },
    ],
  },
  {
    id: 'c5',
    name: 'Apollo Community Health Camp',
    place: 'Whitefield, Bengaluru',
    mobile: '9800050005',   // Demo number — not a real contact
    doctors: [
      { id: 'd8', name: 'Dr. Vikram Singh',   specialisation: 'General Physician' },
      { id: 'd9', name: 'Dr. Shalini Gupta',  specialisation: 'Dermatologist' },
    ],
  },
];

// ─── Token counter (simulates an auto-increment token number) ────────────────
// In reality this would come from the database.
let tokenCounter = 47; // Start mid-sequence to look realistic

export function generateTokenNumber() {
  tokenCounter += 1;
  return `T${String(tokenCounter).padStart(3, '0')}`; // e.g. T048
}

// ─── Time range helper ────────────────────────────────────────────────────────
/**
 * Returns a human-readable estimated time range string.
 * Adapts gradually as queue position and consultation progress change,
 * narrowing smoothly as the patient's turn approaches (15 min minimum, 60 min max cap).
 *
 * Accepts either a numeric positionIndex or an options object:
 *   { patientsAhead, status, activeConsulting, avgConsultationMinutes, dutyStart, doctorAvailability, now }
 */
export function getEstimatedTimeRange(input = 0, maybeOptions = {}) {
  const opts = (typeof input === 'object' && input !== null)
    ? input
    : { patientsAhead: input, ...(maybeOptions || {}) };

  const now = opts.now instanceof Date ? opts.now : new Date();
  const status = String(opts.status || 'waiting').toLowerCase();
  const patientsAhead = Math.max(0, Number(opts.patientsAhead ?? opts.queue_position ?? opts.positionIndex ?? 0) || 0);
  const activeConsulting = Boolean(opts.activeConsulting);
  const rawAvg = Number(
    opts.avgConsultationMinutes ??
    opts.averageConsultationMinutes ??
    opts.average_consultation_minutes ??
    10
  );
  const avgMinutes = Math.max(5, Math.min(30, Number.isFinite(rawAvg) && rawAvg > 0 ? rawAvg : 10));
  const doctorAvailability = String(opts.doctorAvailability || 'available').toLowerCase();

  // Anchor at now, or at dutyStart today if doctor is unavailable/yet to arrive and dutyStart is ahead
  let anchorMs = now.getTime();
  if (opts.dutyStart && typeof opts.dutyStart === 'string' && /^\d{2}:\d{2}/.test(opts.dutyStart)) {
    const [hh, mm] = opts.dutyStart.slice(0, 5).split(':').map(Number);
    if (Number.isFinite(hh) && Number.isFinite(mm)) {
      const dutyToday = new Date(now);
      dutyToday.setHours(hh, mm, 0, 0);
      if (dutyToday.getTime() > anchorMs && doctorAvailability === 'unavailable') {
        anchorMs = dutyToday.getTime();
      }
    }
  }

  // Smooth effective queue load (active consultation ahead adds ~0.5 slot while waiting)
  const isActiveTurn = status === 'called' || status === 'consulting';
  const effectiveAhead = isActiveTurn ? 0 : patientsAhead + (activeConsulting ? 0.5 : 0);

  const rawCentreMinutes = effectiveAhead * avgMinutes;
  // Gradual half-width: narrows smoothly toward 7.5 min (15-min window), capped at 30 min (60-min window)
  const rawHalfWidth = Math.min(30, 7.5 + effectiveAhead * 3.75);

  const rawFromMinutes = Math.max(0, rawCentreMinutes - rawHalfWidth);
  const rawToMinutes = Math.min(
    rawFromMinutes + 60,
    Math.max(rawFromMinutes + 15, rawCentreMinutes + rawHalfWidth)
  );

  // Gentle 5-minute rounding after smooth minute calculation so small ticks never cause 10+ min jumps
  const FIVE_MIN_MS = 5 * 60 * 1000;
  const roundTo5Min = (ms) => Math.round(ms / FIVE_MIN_MS) * FIVE_MIN_MS;

  const startMs = roundTo5Min(anchorMs + rawFromMinutes * 60000);
  let endMs = roundTo5Min(anchorMs + rawToMinutes * 60000);

  // Enforce window width between 15 min and 60 min after rounding
  if (endMs - startMs < 15 * 60000) endMs = startMs + 15 * 60000;
  if (endMs - startMs > 60 * 60000) endMs = startMs + 60 * 60000;

  const formatMs = (ms) =>
    new Date(ms).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });

  return `${formatMs(startMs)} – ${formatMs(endMs)}`;
}

/**
 * Shared wrapper so Booking Confirmation and Check Token always pass identical inputs
 * to getEstimatedTimeRange().
 */
export function getTokenEstimatedTimeRange(record = {}, overrides = {}) {
  const doctorAvail = String(
    record.doctor_availability ||
    record.doctorAvailability ||
    record.availability ||
    record.doctor?.availability ||
    'available'
  ).toLowerCase();

  return getEstimatedTimeRange({
    patientsAhead: record.queue_position ?? record.positionIndex ?? 0,
    status: record.status || 'waiting',
    activeConsulting: Boolean(record.activeConsulting ?? record.active_consulting),
    avgConsultationMinutes:
      record.averageConsultationMinutes ??
      record.average_consultation_minutes ??
      record.doctor?.averageConsultationMinutes ??
      record.doctor?.average_consultation_minutes ??
      10,
    dutyStart:
      record.dutyStart ||
      record.duty_start ||
      record.doctor?.dutyStart ||
      record.doctor?.duty_start,
    doctorAvailability: doctorAvail,
    ...overrides,
  });
}

// ─── Mock active tokens (for "Check Token" screen) ───────────────────────────
// Simulates tokens already in the system that patients can look up by mobile.
export const MOCK_ACTIVE_TOKENS = [
  {
    mobile: '9876543210',
    tokenNumber: 'T042',
    clinicId: 'c1',
    doctorId: 'd1',
    positionIndex: 3,   // 3 patients away from consultation
  },
  {
    mobile: '9123456789',
    tokenNumber: 'T045',
    clinicId: 'c3',
    doctorId: 'd4',
    positionIndex: 1,
  },
  {
    mobile: '8001234567',
    tokenNumber: 'T046',
    clinicId: 'c5',
    doctorId: 'd8',
    positionIndex: 5,
  },
];

// ─── Lookup helpers ───────────────────────────────────────────────────────────
export function getClinicById(id)  { return CLINICS.find(c => c.id === id); }
export function getDoctorById(clinicId, doctorId) {
  const clinic = getClinicById(clinicId);
  return clinic?.doctors.find(d => d.id === doctorId);
}
