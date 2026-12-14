'use client';

import React, { useState, useEffect, useCallback } from 'react';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import DashboardLayout from '@/components/layout/DashboardLayout';
import ProtectedRoute from '@/components/ProtectedRoute';
import Card from '@/components/ui/Card';
import { fincaService, Finca, Lote } from '@/services/finca.service';
import { getFincaActivaId, setFincaActivaId } from '@/utils/fincaActiva';

const MapaFinca = dynamic(() => import('@/components/map/MapaFinca'), {
  ssr: false,
  loading: () => (
    <div className="h-[500px] w-full flex items-center justify-center bg-gray-100 rounded-xl">
      <p className="text-sm text-gray-500 animate-pulse">Cargando visor satelital...</p>
    </div>
  ),
});

export default function ConfigurarMapaPage() {
  const searchParams = useSearchParams();
  const paramFincaId = searchParams.get('fincaId');

  const [finca, setFinca] = useState<Finca | null>(null);
  const [lotes, setLotes] = useState<Lote[]>([]);
  const [loading, setLoading] = useState(true);
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);

  const resolverFincaId = useCallback((): number | null => {
    if (paramFincaId) {
      const parsed = Number(paramFincaId);
      if (!Number.isNaN(parsed) && parsed > 0) {
        setFincaActivaId(parsed);
        return parsed;
      }
    }
    const activa = getFincaActivaId();
    return activa ? Number(activa) : null;
  }, [paramFincaId]);

  const cargarDatos = useCallback(async () => {
    const targetId = resolverFincaId();
    try {
      setLoading(true);
      setMensaje(null);
      setFinca(null);
      setLotes([]);

      const resFinca = targetId
        ? await (fincaService as any).getFincaById?.(targetId) ??
          await (fincaService.getMiFinca as any)(targetId)
        : await fincaService.getMiFinca();

      if (resFinca?.success && resFinca.data) {
        setFinca(resFinca.data);
        if (resFinca.data.id) {
          setFincaActivaId(resFinca.data.id);
        }
      }

      const fincaIdParaLotes = resFinca?.data?.id ?? targetId;
      const resLotes = fincaIdParaLotes
        ? await (fincaService.getLotes as any)(fincaIdParaLotes)
        : await fincaService.getLotes();

      if (resLotes?.success && Array.isArray(resLotes.data)) {
        setLotes(resLotes.data);
      }
    } catch (err: any) {
      console.error('Error cargando datos de la finca:', err);
      setMensaje({
        tipo: 'error',
        texto: err?.response?.data?.message || 'No se pudieron cargar los datos cartográficos de la finca',
      });
    } finally {
      setLoading(false);
    }
  }, [resolverFincaId]);

  useEffect(() => {
    cargarDatos();
  }, [cargarDatos]);

  const handleGuardarPerimetro = async (geometria: any) => {
    const targetId = finca?.id ?? resolverFincaId();
    try {
      setMensaje(null);
      const res = await (fincaService.actualizarPerimetro as any)(geometria, targetId);
      if (res?.success) {
        setFinca(res.data ?? (prev => (prev ? { ...prev, poligonoPerimetro: geometria } : prev)));
        setMensaje({ tipo: 'ok', texto: 'Perímetro general de la finca guardado exitosamente.' });
      }
    } catch (err: any) {
      setMensaje({
        tipo: 'error',
        texto: err?.response?.data?.message || 'Error al guardar el perímetro de la finca',
      });
    }
  };

  const handleCrearLote = async (data: {
    nombre: string;
    tipo: 'agricultura' | 'ganaderia';
    geometria: any;
  }) => {
    const targetId = finca?.id ?? resolverFincaId();
    try {
      setMensaje(null);
      const res = await (fincaService.crearLote as any)(data, targetId);
      if (res?.success && res.data) {
        setLotes((prev) => [...prev, res.data]);
        setMensaje({ tipo: 'ok', texto: `Lote '${data.nombre}' (${data.tipo}) creado exitosamente.` });
      }
    } catch (err: any) {
      setMensaje({
        tipo: 'error',
        texto: err?.response?.data?.message || 'Error al crear el lote',
      });
    }
  };

  const handleActualizarLote = async (id: number, data: Partial<Lote>) => {
    try {
      setMensaje(null);
      const res = await fincaService.actualizarLote(id, data);
      if (res?.success && res.data) {
        setLotes((prev) => prev.map((l) => (l.id === id ? res.data : l)));
        setMensaje({ tipo: 'ok', texto: `Lote '${res.data.nombre}' actualizado exitosamente.` });
      }
    } catch (err: any) {
      setMensaje({
        tipo: 'error',
        texto: err?.response?.data?.message || 'Error al actualizar el lote',
      });
    }
  };

  const handleEliminarMapaCompleto = async () => {
    const targetId = finca?.id ?? resolverFincaId();
    try {
      setMensaje(null);
      const res = await (fincaService.eliminarMapaCompleto as any)(targetId);
      if (res?.success) {
        setFinca((prev) => (prev ? { ...prev, poligonoPerimetro: null } : null));
        setLotes([]);
        if (targetId) {
          localStorage.removeItem(`finca_principal_bounds_${targetId}`);
        }
        setMensaje({
          tipo: 'ok',
          texto: 'Mapa completo y lotes eliminados con éxito. Ahora puedes trazar la finca desde cero.',
        });
      }
    } catch (err: any) {
      setMensaje({
        tipo: 'error',
        texto: err?.response?.data?.message || 'Error al reiniciar el mapa de la finca',
      });
    }
  };

  const handleEliminarLote = async (id: number) => {
    if (!confirm('¿Está seguro de eliminar este lote? Se registrará en la bitácora.')) return;
    try {
      await fincaService.eliminarLote(id);
      setLotes((prev) => prev.filter((l) => l.id !== id));
      setMensaje({ tipo: 'ok', texto: 'Lote eliminado de la finca.' });
    } catch (err: any) {
      setMensaje({
        tipo: 'error',
        texto: err?.response?.data?.message || 'Error al eliminar el lote',
      });
    }
  };

  return (
    <ProtectedRoute>
      <DashboardLayout>
        <div className="space-y-6">
          <Card
            title="Cartografía Satelital y Lotes de la Finca"
            subtitle={
              finca
                ? `Finca: ${finca.nombre} — Gestión de polígono perimetral y sub-lotes agrícolas y ganaderos`
                : 'Gestión cartográfica'
            }
          >
            {mensaje && (
              <div
                className={`mb-4 p-3 rounded-lg text-xs font-medium ${
                  mensaje.tipo === 'ok'
                    ? 'bg-green-50 text-green-800 border border-green-200'
                    : 'bg-red-50 text-red-800 border border-red-200'
                }`}
              >
                {mensaje.texto}
              </div>
            )}

            {!loading && finca && (
              <MapaFinca
                key={`mapa-finca-${finca.id}`}
                fincaId={String(finca.id)}
                nombreFinca={finca.nombre}
                perimetroInicial={finca.poligonoPerimetro}
                lotesExistentes={lotes as any}
                onGuardarPerimetro={handleGuardarPerimetro}
                onCrearLote={handleCrearLote}
                onActualizarLote={handleActualizarLote}
                onEliminarMapaCompleto={handleEliminarMapaCompleto}
              />
            )}
          </Card>

          <Card title="Sub-lotes Registrados" subtitle="Visibilidad cruzada de lotes agrícolas y ganaderos">
            {lotes.length === 0 ? (
              <p className="text-xs text-gray-500 py-4 text-center">
                No hay lotes registrados aún. Usa la herramienta del mapa para dibujar un lote.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {lotes.map((lote) => (
                  <div
                    key={lote.id}
                    className={`p-4 rounded-xl border flex flex-col justify-between ${
                      lote.tipo === 'agricultura'
                        ? 'bg-green-50/50 border-green-200'
                        : 'bg-amber-50/50 border-amber-200'
                    }`}
                  >
                    <div>
                      <div className="flex justify-between items-start mb-2">
                        <h4 className="text-sm font-bold text-gray-900">{lote.nombre}</h4>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                            lote.tipo === 'agricultura'
                              ? 'bg-green-200 text-green-900'
                              : 'bg-amber-200 text-amber-900'
                          }`}
                        >
                          {lote.tipo}
                        </span>
                      </div>
                      <p className="text-xs text-gray-600">
                        Creado por:{' '}
                        <span className="font-semibold">{lote.creadoPor?.nombre || 'Usuario'}</span>
                      </p>
                    </div>

                    <div className="mt-4 pt-3 border-t border-gray-200/60 flex justify-end">
                      <button
                        type="button"
                        onClick={() => handleEliminarLote(lote.id)}
                        className="text-xs text-red-600 hover:text-red-800 font-medium"
                      >
                        Eliminar Lote
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}