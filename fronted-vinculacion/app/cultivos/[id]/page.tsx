'use client';

import { useParams } from 'next/navigation';
import { CultivosScreen } from '@/components/CultivosScreen';

export default function CultivoDetalleRoute() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);

  if (!Number.isInteger(id) || id <= 0) {
    return <div className="p-8 text-center text-gray-600">El identificador del cultivo no es válido.</div>;
  }

  return <CultivosScreen cultivoIdOverride={id} />;
}
