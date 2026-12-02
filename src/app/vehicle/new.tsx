import { router } from 'expo-router';

import { addOilChange, createVehicle } from '@/db/vehicles';
import { VehicleForm } from '@/ui/vehicle-form';

export default function NewVehicleScreen() {
  return (
    <VehicleForm
      submitLabel="Salvar e informar odômetro"
      askOilChange
      onSubmit={async ({ lastOilChangeKm, ...vehicle }) => {
        const id = await createVehicle(vehicle);
        if (lastOilChangeKm) await addOilChange(id, lastOilChangeKm);
        // Logo após cadastrar, já pede o odômetro atual.
        router.replace({ pathname: '/vehicle/[id]/odometer', params: { id: String(id) } });
      }}
    />
  );
}
