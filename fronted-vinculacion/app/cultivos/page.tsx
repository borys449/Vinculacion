'use client';

import { Suspense } from 'react';
import { CultivosScreen } from '@/components/CultivosScreen';

export default function CultivosPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center min-h-screen bg-gray-50">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-green-600"></div>
        </div>
      }
    >
      <CultivosScreen />
    </Suspense>
  );
}
