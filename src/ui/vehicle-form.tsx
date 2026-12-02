import { useState } from 'react';
import { Alert, KeyboardAvoidingView, ScrollView, Text, View } from 'react-native';

import { VEHICLE_TYPES, type Vehicle, type VehicleInput, type VehicleType } from '@/db/vehicles';
import { Button, Card, Chips, Field, Label, s } from '@/ui/kit';

export type VehicleFormResult = VehicleInput & { lastOilChangeKm: number | null };

/** Decimal aceitando vírgula ("11,5") ou ponto ("11.5"). */
const toNum = (t: string) => {
  const clean = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t;
  const n = Number(clean);
  return t.trim() === '' || !Number.isFinite(n) ? null : n;
};
/** Inteiro ignorando separador de milhar ("42.000" -> 42000). */
const toInt = (t: string) => {
  const digits = t.replace(/\D/g, '');
  return digits ? parseInt(digits, 10) : null;
};

export function VehicleForm({
  initial,
  submitLabel,
  askOilChange,
  onSubmit,
}: {
  initial?: Vehicle;
  submitLabel: string;
  askOilChange?: boolean;
  onSubmit: (v: VehicleFormResult) => Promise<void>;
}) {
  const [type, setType] = useState<VehicleType>(initial?.type ?? 'Carro');
  const [brand, setBrand] = useState(initial?.brand ?? '');
  const [model, setModel] = useState(initial?.model ?? '');
  const [year, setYear] = useState(initial ? String(initial.year) : '');
  const [plate, setPlate] = useState(initial?.plate ?? '');
  const [tank, setTank] = useState(initial?.tank_liters ? String(initial.tank_liters) : '');
  const [kml, setKml] = useState(initial?.km_per_liter ? String(initial.km_per_liter) : '');
  const [oilInterval, setOilInterval] = useState(String(initial?.oil_interval_km ?? 10000));
  const [lastOil, setLastOil] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    const y = Number(year);
    const maxYear = new Date().getFullYear() + 1;
    if (!model.trim()) return Alert.alert('Falta o modelo', 'Informe o modelo do veículo.');
    if (!Number.isInteger(y) || y < 1900 || y > maxYear) {
      return Alert.alert('Ano inválido', `Informe um ano entre 1900 e ${maxYear}.`);
    }
    const interval = toInt(oilInterval);
    if (!interval || interval < 500) {
      return Alert.alert('Intervalo inválido', 'Informe o intervalo de troca de óleo em km (ex.: 10000).');
    }
    setSaving(true);
    try {
      await onSubmit({
        type,
        brand: brand.trim() || null,
        model: model.trim(),
        year: y,
        plate: plate.trim().toUpperCase() || null,
        tank_liters: toNum(tank),
        km_per_liter: toNum(kml),
        oil_interval_km: Math.round(interval),
        lastOilChangeKm: toInt(lastOil),
      });
    } catch (e) {
      Alert.alert('Erro ao salvar', String(e));
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={s.screen}>
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <Card>
          <View style={{ marginBottom: 14 }}>
            <Label>Tipo</Label>
            <Chips options={VEHICLE_TYPES} value={type} onChange={setType} />
          </View>
          <Field label="Marca (opcional)" value={brand} onChangeText={setBrand} placeholder="Ex.: Volkswagen" />
          <Field label="Modelo *" value={model} onChangeText={setModel} placeholder="Ex.: Gol 1.0" />
          <Field
            label="Ano *"
            value={year}
            onChangeText={setYear}
            placeholder="Ex.: 2018"
            keyboardType="number-pad"
            maxLength={4}
          />
          <Field
            label="Placa (opcional)"
            value={plate}
            onChangeText={setPlate}
            placeholder="ABC1D23"
            autoCapitalize="characters"
            maxLength={8}
          />
        </Card>

        <Card>
          <Text style={[s.label, { fontSize: 16 }]}>Para os lembretes</Text>
          <Text style={[s.hint, { marginBottom: 12, marginTop: 0 }]}>
            Opcional agora. Usado para avisar quando abastecer e trocar o óleo.
          </Text>
          <Field
            label="Capacidade do tanque (litros)"
            value={tank}
            onChangeText={setTank}
            keyboardType="decimal-pad"
            placeholder="Ex.: 50"
          />
          <Field
            label="Consumo médio (km/L)"
            value={kml}
            onChangeText={setKml}
            keyboardType="decimal-pad"
            placeholder="Ex.: 11,5"
          />
          <Field
            label="Trocar óleo a cada (km)"
            value={oilInterval}
            onChangeText={setOilInterval}
            keyboardType="number-pad"
          />
          {askOilChange ? (
            <Field
              label="Km da última troca de óleo"
              value={lastOil}
              onChangeText={setLastOil}
              keyboardType="number-pad"
              placeholder="Ex.: 42000"
              hint="Está na etiqueta do para-brisa ou na nota da oficina."
            />
          ) : null}
        </Card>

        <Button title={submitLabel} onPress={submit} loading={saving} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
