import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';

import { getEstimatedKm, listVehicles, type Vehicle } from '@/db/vehicles';
import { Button, Card, formatKm, s } from '@/ui/kit';

type Row = Vehicle & { km: number | null };

export default function VehiclesScreen() {
  const [rows, setRows] = useState<Row[] | null>(null);

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      (async () => {
        const vehicles = await listVehicles();
        const withKm = await Promise.all(
          vehicles.map(async (v) => ({ ...v, km: await getEstimatedKm(v.id) })),
        );
        if (alive) setRows(withKm);
      })();
      return () => {
        alive = false;
      };
    }, []),
  );

  return (
    <View style={s.screen}>
      <FlatList
        contentContainerStyle={s.content}
        data={rows ?? []}
        keyExtractor={(v) => String(v.id)}
        ListEmptyComponent={
          rows ? (
            <Card>
              <Text style={s.title}>Nenhum veículo ainda</Text>
              <Text style={s.subtitle}>
                Cadastre seu veículo e informe o odômetro para começar a acompanhar a quilometragem.
              </Text>
            </Card>
          ) : undefined
        }
        renderItem={({ item }) => (
          <Pressable onPress={() => router.push(`/vehicle/${item.id}`)}>
            <Card>
              <View style={s.row}>
                <View style={{ flex: 1 }}>
                  <Text style={s.title}>
                    {[item.brand, item.model].filter(Boolean).join(' ')} {item.year}
                  </Text>
                  <Text style={s.subtitle}>
                    {item.type}
                    {item.plate ? ` · ${item.plate}` : ''}
                  </Text>
                </View>
                <Text style={{ fontSize: 16, fontWeight: '600' }}>{formatKm(item.km)}</Text>
              </View>
            </Card>
          </Pressable>
        )}
        ListFooterComponent={
          <Button title="+ Cadastrar veículo" onPress={() => router.push('/vehicle/new')} />
        }
      />
    </View>
  );
}
