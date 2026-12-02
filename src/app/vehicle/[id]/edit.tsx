import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { getVehicle, updateVehicle, type Vehicle } from '@/db/vehicles';
import { VehicleForm } from '@/ui/vehicle-form';

export default function EditVehicleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);

  useEffect(() => {
    getVehicle(Number(id)).then(setVehicle);
  }, [id]);

  if (!vehicle) return null;
  return (
    <VehicleForm
      initial={vehicle}
      submitLabel="Salvar alterações"
      onSubmit={async ({ lastOilChangeKm: _ignored, ...data }) => {
        await updateVehicle(vehicle.id, data);
        router.back();
      }}
    />
  );
}
