// Registra a tarefa de GPS em segundo plano antes de qualquer tela (precisa estar no escopo global).
import '@/tracking/location-task';

import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { getDb } from '@/db/database';
import { setupNotifications } from '@/reminders/reminders';
import { colors } from '@/ui/kit';

export default function RootLayout() {
  useEffect(() => {
    getDb().catch((e) => console.error('Falha ao abrir o banco', e));
    setupNotifications().catch(() => {});
  }, []);

  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.card },
          headerTintColor: colors.text,
          contentStyle: { backgroundColor: colors.bg },
        }}>
        <Stack.Screen name="index" options={{ title: 'Meus veículos' }} />
        <Stack.Screen name="vehicle/new" options={{ title: 'Cadastrar veículo' }} />
        <Stack.Screen name="vehicle/[id]/index" options={{ title: 'Veículo' }} />
        <Stack.Screen name="vehicle/[id]/edit" options={{ title: 'Editar veículo' }} />
        <Stack.Screen name="vehicle/[id]/odometer" options={{ title: 'Informar odômetro' }} />
      </Stack>
    </>
  );
}
