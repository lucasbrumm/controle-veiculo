import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';

import { getSetting, setSetting } from '@/db/database';
import { addGpsSegment } from '@/db/vehicles';
import { checkAndNotify } from '@/reminders/reminders';

/**
 * ESQUELETO do rastreio por GPS em segundo plano.
 *
 * Como funciona: o Android entrega lotes de posições para a tarefa abaixo (mesmo com o app
 * fechado, via serviço em primeiro plano com notificação fixa). Somamos a distância entre
 * pontos consecutivos e gravamos em `gps_segments` para o veículo "em rastreio".
 * O km atual estimado = última leitura do odômetro + soma dos trechos depois dela.
 *
 * IMPORTANTE: este arquivo precisa ser importado no topo do app (src/app/_layout.tsx)
 * para que a tarefa seja registrada antes do sistema chamá-la.
 */
export const LOCATION_TASK = 'controle-veiculo-gps';

const KEY_VEHICLE = 'tracking:vehicleId';
const KEY_LAST_POINT = 'tracking:lastPoint';

/** Ignora pontos com precisão pior que isso (metros). */
const MAX_ACCURACY_M = 35;
/** Ignora deslocamentos menores que isso (ruído do GPS parado). */
const MIN_STEP_M = 20;
/** Ignora saltos impossíveis (> 250 km/h entre dois pontos). */
const MAX_SPEED_MS = 70;

type Point = { lat: number; lon: number; t: number };

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(
  LOCATION_TASK,
  async ({ data, error }) => {
    if (error || !data) return;
    const vehicleIdStr = await getSetting(KEY_VEHICLE);
    if (!vehicleIdStr) return;
    const vehicleId = Number(vehicleIdStr);

    const lastRaw = await getSetting(KEY_LAST_POINT);
    let last: Point | null = lastRaw ? JSON.parse(lastRaw) : null;
    let meters = 0;

    for (const loc of data.locations) {
      if ((loc.coords.accuracy ?? 999) > MAX_ACCURACY_M) continue;
      const p: Point = { lat: loc.coords.latitude, lon: loc.coords.longitude, t: loc.timestamp };
      if (last) {
        const d = haversineMeters(last, p);
        const dt = Math.max(1, (p.t - last.t) / 1000);
        if (d < MIN_STEP_M) continue; // não move o "último ponto" para não perder trechos lentos
        if (d / dt <= MAX_SPEED_MS) meters += d;
      }
      last = p;
    }

    if (last) await setSetting(KEY_LAST_POINT, JSON.stringify(last));
    if (meters > 0) {
      await addGpsSegment(vehicleId, meters / 1000);
      await checkAndNotify(vehicleId);
    }
  },
);

export async function getTrackedVehicleId(): Promise<number | null> {
  const v = await getSetting(KEY_VEHICLE);
  return v ? Number(v) : null;
}

/** Pede as permissões e inicia o rastreio para um veículo. Retorna mensagem de erro, se houver. */
export async function startTracking(vehicleId: number): Promise<string | null> {
  const fg = await Location.requestForegroundPermissionsAsync();
  if (!fg.granted) return 'Permissão de localização negada.';
  const bg = await Location.requestBackgroundPermissionsAsync();
  if (!bg.granted) {
    return 'Para medir o km com o app fechado, permita a localização "o tempo todo" nas configurações.';
  }

  await setSetting(KEY_VEHICLE, String(vehicleId));
  await setSetting(KEY_LAST_POINT, null);

  if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK)) {
    await Location.stopLocationUpdatesAsync(LOCATION_TASK);
  }
  await Location.startLocationUpdatesAsync(LOCATION_TASK, {
    accuracy: Location.Accuracy.High,
    distanceInterval: 50,
    deferredUpdatesInterval: 60_000,
    pausesUpdatesAutomatically: true,
    activityType: Location.ActivityType.AutomotiveNavigation,
    foregroundService: {
      notificationTitle: 'Controle de veículo',
      notificationBody: 'Medindo a quilometragem pelo GPS',
      killServiceOnDestroy: false,
    },
  });
  return null;
}

export async function stopTracking(): Promise<void> {
  await setSetting(KEY_VEHICLE, null);
  await setSetting(KEY_LAST_POINT, null);
  if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK)) {
    await Location.stopLocationUpdatesAsync(LOCATION_TASK);
  }
}

function haversineMeters(a: Point, b: Point): number {
  const R = 6371000;
  const toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
