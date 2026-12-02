import { getDb, nowIso } from './database';

export const VEHICLE_TYPES = ['Carro', 'Moto', 'Caminhonete', 'Caminhão', 'Outro'] as const;
export type VehicleType = (typeof VEHICLE_TYPES)[number];

export type Vehicle = {
  id: number;
  type: VehicleType;
  brand: string | null;
  model: string;
  year: number;
  plate: string | null;
  tank_liters: number | null;
  km_per_liter: number | null;
  oil_interval_km: number;
  created_at: string;
};

export type VehicleInput = Omit<Vehicle, 'id' | 'created_at'>;

export type OdometerSource = 'manual' | 'photo';

export type OdometerReading = {
  id: number;
  vehicle_id: number;
  km: number;
  source: OdometerSource;
  created_at: string;
};

// ---------- Veículos ----------

export async function listVehicles(): Promise<Vehicle[]> {
  const db = await getDb();
  return db.getAllAsync<Vehicle>('SELECT * FROM vehicles ORDER BY created_at DESC');
}

export async function getVehicle(id: number): Promise<Vehicle | null> {
  const db = await getDb();
  return db.getFirstAsync<Vehicle>('SELECT * FROM vehicles WHERE id = ?', id);
}

export async function createVehicle(v: VehicleInput): Promise<number> {
  const db = await getDb();
  const res = await db.runAsync(
    `INSERT INTO vehicles (type, brand, model, year, plate, tank_liters, km_per_liter, oil_interval_km, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    v.type,
    v.brand,
    v.model,
    v.year,
    v.plate,
    v.tank_liters,
    v.km_per_liter,
    v.oil_interval_km,
    nowIso(),
  );
  return res.lastInsertRowId;
}

export async function updateVehicle(id: number, v: VehicleInput): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `UPDATE vehicles SET type = ?, brand = ?, model = ?, year = ?, plate = ?,
       tank_liters = ?, km_per_liter = ?, oil_interval_km = ? WHERE id = ?`,
    v.type,
    v.brand,
    v.model,
    v.year,
    v.plate,
    v.tank_liters,
    v.km_per_liter,
    v.oil_interval_km,
    id,
  );
}

export async function deleteVehicle(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM vehicles WHERE id = ?', id);
}

// ---------- Odômetro ----------

export async function addOdometerReading(
  vehicleId: number,
  km: number,
  source: OdometerSource,
): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'INSERT INTO odometer_readings (vehicle_id, km, source, created_at) VALUES (?, ?, ?, ?)',
    vehicleId,
    Math.round(km),
    source,
    nowIso(),
  );
}

export async function getLastReading(vehicleId: number): Promise<OdometerReading | null> {
  const db = await getDb();
  return db.getFirstAsync<OdometerReading>(
    'SELECT * FROM odometer_readings WHERE vehicle_id = ? ORDER BY created_at DESC, id DESC LIMIT 1',
    vehicleId,
  );
}

export async function listReadings(vehicleId: number, limit = 20): Promise<OdometerReading[]> {
  const db = await getDb();
  return db.getAllAsync<OdometerReading>(
    'SELECT * FROM odometer_readings WHERE vehicle_id = ? ORDER BY created_at DESC, id DESC LIMIT ?',
    vehicleId,
    limit,
  );
}

/**
 * Km estimado agora = última leitura do odômetro + distância medida pelo GPS depois dela.
 * Cada nova leitura "zera" a correção do GPS, então o erro do GPS não se acumula.
 */
export async function getEstimatedKm(vehicleId: number): Promise<number | null> {
  const last = await getLastReading(vehicleId);
  if (!last) return null;
  const db = await getDb();
  const row = await db.getFirstAsync<{ total: number | null }>(
    'SELECT SUM(km) AS total FROM gps_segments WHERE vehicle_id = ? AND recorded_at > ?',
    vehicleId,
    last.created_at,
  );
  return Math.round(last.km + (row?.total ?? 0));
}

// ---------- Abastecimento e óleo (base para os lembretes) ----------

export async function addFuelUp(vehicleId: number, km: number, liters: number | null = null) {
  const db = await getDb();
  await db.runAsync(
    'INSERT INTO fuel_ups (vehicle_id, km, liters, full_tank, created_at) VALUES (?, ?, ?, 1, ?)',
    vehicleId,
    Math.round(km),
    liters,
    nowIso(),
  );
}

export async function getLastFuelUp(vehicleId: number) {
  const db = await getDb();
  return db.getFirstAsync<{ km: number; created_at: string }>(
    'SELECT km, created_at FROM fuel_ups WHERE vehicle_id = ? ORDER BY created_at DESC, id DESC LIMIT 1',
    vehicleId,
  );
}

export async function addOilChange(vehicleId: number, km: number) {
  const db = await getDb();
  await db.runAsync(
    'INSERT INTO oil_changes (vehicle_id, km, created_at) VALUES (?, ?, ?)',
    vehicleId,
    Math.round(km),
    nowIso(),
  );
}

export async function getLastOilChange(vehicleId: number) {
  const db = await getDb();
  return db.getFirstAsync<{ km: number; created_at: string }>(
    'SELECT km, created_at FROM oil_changes WHERE vehicle_id = ? ORDER BY created_at DESC, id DESC LIMIT 1',
    vehicleId,
  );
}

export async function addGpsSegment(vehicleId: number, km: number) {
  const db = await getDb();
  await db.runAsync(
    'INSERT INTO gps_segments (vehicle_id, km, recorded_at) VALUES (?, ?, ?)',
    vehicleId,
    km,
    nowIso(),
  );
}
