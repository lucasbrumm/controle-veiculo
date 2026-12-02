import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { getSetting, setSetting } from '@/db/database';
import {
  getEstimatedKm,
  getLastFuelUp,
  getLastOilChange,
  getVehicle,
  type Vehicle,
} from '@/db/vehicles';

/** Avisar quando faltar isto (ou menos) para a troca de óleo. */
const OIL_WARN_BEFORE_KM = 500;
/** Avisar quando a autonomia estimada restante cair abaixo desta fração do tanque. */
const FUEL_WARN_FRACTION = 0.2;

export type ReminderStatus = {
  currentKm: number | null;
  oil: { dueAtKm: number; remainingKm: number } | null;
  fuel: { autonomyKm: number; remainingKm: number } | null;
};

/**
 * Calcula a situação de óleo e combustível de um veículo.
 * - Óleo: última troca registrada (ou, se não houver, a primeira leitura) + intervalo do veículo.
 * - Combustível: tanque (L) x consumo (km/L) a partir do último abastecimento de tanque cheio.
 */
export async function getReminderStatus(vehicle: Vehicle): Promise<ReminderStatus> {
  const currentKm = await getEstimatedKm(vehicle.id);
  if (currentKm === null) return { currentKm, oil: null, fuel: null };

  let oil: ReminderStatus['oil'] = null;
  const lastOil = await getLastOilChange(vehicle.id);
  if (lastOil) {
    const dueAtKm = lastOil.km + vehicle.oil_interval_km;
    oil = { dueAtKm, remainingKm: dueAtKm - currentKm };
  }

  let fuel: ReminderStatus['fuel'] = null;
  const lastFuel = await getLastFuelUp(vehicle.id);
  if (lastFuel && vehicle.tank_liters && vehicle.km_per_liter) {
    const autonomyKm = Math.round(vehicle.tank_liters * vehicle.km_per_liter);
    fuel = { autonomyKm, remainingKm: autonomyKm - (currentKm - lastFuel.km) };
  }

  return { currentKm, oil, fuel };
}

export async function setupNotifications(): Promise<boolean> {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('lembretes', {
      name: 'Lembretes do veículo',
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted;
}

/**
 * Confere os limites e dispara notificação local se necessário.
 * Chamada ao salvar uma leitura de odômetro e pela tarefa de GPS.
 * Cada aviso é enviado uma única vez por "ciclo" (por troca de óleo / por abastecimento).
 */
export async function checkAndNotify(vehicleId: number): Promise<void> {
  const vehicle = await getVehicle(vehicleId);
  if (!vehicle) return;
  const status = await getReminderStatus(vehicle);
  const name = `${vehicle.model} ${vehicle.year}`;

  if (status.oil && status.oil.remainingKm <= OIL_WARN_BEFORE_KM) {
    const key = `notified:oil:${vehicleId}:${status.oil.dueAtKm}`;
    if (!(await getSetting(key))) {
      await notify(
        'Troca de óleo',
        status.oil.remainingKm > 0
          ? `${name}: faltam ${status.oil.remainingKm} km para a troca de óleo.`
          : `${name}: a troca de óleo venceu há ${-status.oil.remainingKm} km.`,
      );
      await setSetting(key, '1');
    }
  }

  if (status.fuel && status.fuel.remainingKm <= status.fuel.autonomyKm * FUEL_WARN_FRACTION) {
    const lastFuel = await getLastFuelUp(vehicleId);
    const key = `notified:fuel:${vehicleId}:${lastFuel?.created_at}`;
    if (!(await getSetting(key))) {
      await notify(
        'Hora de abastecer',
        `${name}: autonomia estimada de ~${Math.max(0, status.fuel.remainingKm)} km.`,
      );
      await setSetting(key, '1');
    }
  }
}

async function notify(title: string, body: string) {
  await Notifications.scheduleNotificationAsync({
    content: { title, body },
    trigger: Platform.OS === 'android' ? { channelId: 'lembretes' } : null,
  });
}
