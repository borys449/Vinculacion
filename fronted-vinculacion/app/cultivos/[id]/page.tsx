'use client';

import { Suspense } from 'react';
import { useParams } from 'next/navigation';
import { CultivosScreen } from '@/components/CultivosScreen';

export default function CultivoDetalleRoute() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);

  if (!Number.isInteger(id) || id <= 0) {
    return <div className="p-8 text-center text-gray-600">El identificador del cultivo no es válido.</div>;
  }

  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center min-h-screen bg-gray-50">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-green-600"></div>
        </div>
      }
    >
      <CultivosScreen cultivoIdOverride={id} />
    </Suspense>
  );
}
