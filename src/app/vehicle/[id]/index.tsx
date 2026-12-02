import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';

import {
  addFuelUp,
  addOilChange,
  deleteVehicle,
  getVehicle,
  listReadings,
  type OdometerReading,
  type Vehicle,
} from '@/db/vehicles';
import { getReminderStatus, type ReminderStatus } from '@/reminders/reminders';
import { getTrackedVehicleId, startTracking, stopTracking } from '@/tracking/location-task';
import { Button, Card, colors, formatKm, s } from '@/ui/kit';

export default function VehicleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const vehicleId = Number(id);
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  const [status, setStatus] = useState<ReminderStatus | null>(null);
  const [readings, setReadings] = useState<OdometerReading[]>([]);
  const [tracking, setTracking] = useState(false);

  const load = useCallback(async () => {
    const v = await getVehicle(vehicleId);
    setVehicle(v);
    if (!v) return;
    setStatus(await getReminderStatus(v));
    setReadings(await listReadings(vehicleId, 10));
    setTracking((await getTrackedVehicleId()) === vehicleId);
  }, [vehicleId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (!vehicle) return null;
  const name = [vehicle.brand, vehicle.model].filter(Boolean).join(' ');
  const currentKm = status?.currentKm ?? null;

  const registerNow = (what: 'oil' | 'fuel') => {
    if (currentKm === null) {
      Alert.alert('Informe o odômetro', 'Primeiro informe o odômetro atual do veículo.');
      return;
    }
    const label = what === 'oil' ? 'troca de óleo' : 'abastecimento (tanque cheio)';
    Alert.alert('Registrar', `Registrar ${label} com ${formatKm(currentKm)}?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Registrar',
        onPress: async () => {
          if (what === 'oil') await addOilChange(vehicleId, currentKm);
          else await addFuelUp(vehicleId, currentKm);
          load();
        },
      },
    ]);
  };

  const toggleTracking = async () => {
    if (tracking) {
      await stopTracking();
    } else {
      const err = await startTracking(vehicleId);
      if (err) Alert.alert('GPS', err);
    }
    load();
  };

  const remove = () =>
    Alert.alert('Excluir veículo', `Excluir ${name} e todo o histórico?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: async () => {
          if (tracking) await stopTracking();
          await deleteVehicle(vehicleId);
          router.back();
        },
      },
    ]);

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <Stack.Screen options={{ title: `${name} ${vehicle.year}` }} />

      <Card>
        <Text style={s.subtitle}>
          {vehicle.type} · {vehicle.year}
          {vehicle.plate ? ` · ${vehicle.plate}` : ''}
        </Text>
        <Text style={[s.big, { marginTop: 8 }]}>{formatKm(currentKm)}</Text>
        <Text style={s.hint}>
          {currentKm === null
            ? 'Nenhuma leitura de odômetro ainda.'
            : tracking
              ? 'Última leitura + distância medida pelo GPS.'
              : 'Última leitura informada.'}
        </Text>
        <Button
          title={currentKm === null ? 'Informar odômetro' : 'Atualizar odômetro'}
          onPress={() => router.push({ pathname: '/vehicle/[id]/odometer', params: { id } })}
        />
      </Card>

      <Card>
        <Text style={[s.label, { fontSize: 16 }]}>Lembretes</Text>
        <ReminderLine
          title="Troca de óleo"
          remaining={status?.oil?.remainingKm ?? null}
          detail={status?.oil ? `Próxima em ${formatKm(status.oil.dueAtKm)}` : 'Registre a última troca para calcular.'}
          warnBelow={500}
        />
        <ReminderLine
          title="Combustível"
          remaining={status?.fuel?.remainingKm ?? null}
          detail={
            status?.fuel
              ? `Autonomia do tanque cheio: ~${formatKm(status.fuel.autonomyKm)}`
              : vehicle.tank_liters && vehicle.km_per_liter
                ? 'Registre um abastecimento de tanque cheio para calcular.'
                : 'Informe tanque e consumo em "Editar" para calcular.'
          }
          warnBelow={status?.fuel ? status.fuel.autonomyKm * 0.2 : 0}
        />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Button title="Troquei o óleo" variant="secondary" onPress={() => registerNow('oil')} />
          </View>
          <View style={{ flex: 1 }}>
            <Button title="Abasteci" variant="secondary" onPress={() => registerNow('fuel')} />
          </View>
        </View>
      </Card>

      <Card>
        <Text style={[s.label, { fontSize: 16 }]}>Medir km pelo GPS (experimental)</Text>
        <Text style={[s.hint, { marginTop: 0 }]}>
          Soma os km rodados em segundo plano. Uma notificação fixa aparece enquanto estiver ativo.
          Cada nova leitura do odômetro corrige o valor.
        </Text>
        <Button
          title={tracking ? 'Parar rastreio' : 'Iniciar rastreio neste veículo'}
          variant={tracking ? 'danger' : 'primary'}
          onPress={toggleTracking}
        />
      </Card>

      {readings.length > 0 ? (
        <Card>
          <Text style={[s.label, { fontSize: 16 }]}>Leituras recentes</Text>
          {readings.map((r) => (
            <View key={r.id} style={[s.row, { paddingVertical: 6 }]}>
              <Text>{new Date(r.created_at).toLocaleString('pt-BR')}</Text>
              <Text style={{ fontWeight: '600' }}>
                {formatKm(r.km)} {r.source === 'photo' ? '📷' : ''}
              </Text>
            </View>
          ))}
        </Card>
      ) : null}

      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Button
            title="Editar"
            variant="secondary"
            onPress={() => router.push({ pathname: '/vehicle/[id]/edit', params: { id } })}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Button title="Excluir" variant="danger" onPress={remove} />
        </View>
      </View>
    </ScrollView>
  );
}

function ReminderLine({
  title,
  remaining,
  detail,
  warnBelow,
}: {
  title: string;
  remaining: number | null;
  detail: string;
  warnBelow: number;
}) {
  const color =
    remaining === null ? colors.muted : remaining <= 0 ? colors.danger : remaining <= warnBelow ? colors.warn : colors.ok;
  return (
    <View style={{ marginBottom: 12 }}>
      <View style={s.row}>
        <Text style={{ fontSize: 15, color: colors.text }}>{title}</Text>
        <Text style={{ fontSize: 15, fontWeight: '700', color }}>
          {remaining === null ? '—' : remaining <= 0 ? `vencido (${formatKm(-remaining)})` : `faltam ${formatKm(remaining)}`}
        </Text>
      </View>
      <Text style={s.hint}>{detail}</Text>
    </View>
  );
}
