'use client';

import React, { Suspense, useState, useEffect, useCallback, useMemo } from 'react';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import DashboardLayout from '@/components/layout/DashboardLayout';
import ProtectedRoute from '@/components/ProtectedRoute';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import { fincaService, Finca, Lote, UnidadArea } from '@/services/finca.service';
import { getFincaActivaId, setFincaActivaId } from '@/utils/fincaActiva';
import {
  calculatePolygonAreaSquareMeters,
  convertAreaToSquareMeters,
  convertSquareMetersToArea,
  formatAreaUnitLabel,
} from '@/utils/geoSpatial';

const MapaFinca = dynamic(() => import('@/components/map/MapaFinca'), {
  ssr: false,
  loading: () => (
    <div className="h-[500px] w-full flex items-center justify-center bg-gray-100 rounded-xl">
      <p className="text-sm text-gray-500 animate-pulse">Cargando visor satelital...</p>
    </div>
  ),
});

const obtenerAreaLoteM2 = (lote: any): number => {
  const polyM2 = lote?.geometria ? calculatePolygonAreaSquareMeters(lote.geometria) : 0;
  if (polyM2 > 0) return polyM2;
  const num = Number(lote?.area);
  if (Number.isFinite(num) && num > 0) {
    return convertAreaToSquareMeters(num, (lote.unidad || 'hectareas') as any);
  }
  return 0;
};

function ConfigurarMapaContent() {
  const searchParams = useSearchParams();
  const paramFincaId = searchParams.get('fincaId');

  const [finca, setFinca] = useState<Finca | null>(null);
  const [lotes, setLotes] = useState<Lote[]>([]);
  const [loading, setLoading] = useState(true);
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);

  // Una sola unidad general para finca y lotes en Modo Básico
  const [unidadGeneral, setUnidadGeneral] = useState<UnidadArea>('hectareas');
  const [nuevaAreaTotal, setNuevaAreaTotal] = useState<string>('');
  const [guardandoAreaFinca, setGuardandoAreaFinca] = useState(false);

  const [formLoteBasico, setFormLoteBasico] = useState<{
    nombre: string;
    tipo: 'agricultura' | 'ganaderia';
    area: string;
  }>({
    nombre: '',
    tipo: 'agricultura',
    area: '',
  });
  const [guardandoLoteBasico, setGuardandoLoteBasico] = useState(false);
  const [editandoLoteId, setEditandoLoteId] = useState<number | null>(null);
  const [mostrarGuiaMapa, setMostrarGuiaMapa] = useState(false);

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
        ? await ((fincaService as any).getFincaById?.(targetId) ??
            (fincaService.getMiFinca as any)(targetId))
        : await fincaService.getMiFinca();

      if (resFinca?.success && resFinca.data) {
        const fData: Finca = resFinca.data;
        setFinca(fData);
        if (fData.id) {
          setFincaActivaId(fData.id);
        }
        const unidadF: UnidadArea = (fData.unidadArea || 'hectareas') as UnidadArea;
        setUnidadGeneral(unidadF);
        setNuevaAreaTotal(fData.areaTotal ? String(fData.areaTotal) : '');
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
        texto:
          err?.response?.data?.message ||
          'No se pudieron cargar los datos de configuración de la finca',
      });
    } finally {
      setLoading(false);
    }
  }, [resolverFincaId]);

  useEffect(() => {
    cargarDatos();
  }, [cargarDatos]);

  const esModoBasico = finca?.modoGestion === 'basico';
  const esModoAvanzado = finca?.modoGestion === 'avanzado';

  const resumenBasico = useMemo(() => {
    const totalFincaM2 = finca?.areaTotal
      ? convertAreaToSquareMeters(
          Number(finca.areaTotal),
          ((finca.unidadArea || unidadGeneral) as any)
        )
      : 0;
    const ocupadoM2 = lotes.reduce((acc, l) => acc + obtenerAreaLoteM2(l), 0);
    const disponibleM2 = Math.max(0, totalFincaM2 - ocupadoM2);

    return {
      totalEnUnidad: Math.round(convertSquareMetersToArea(totalFincaM2, unidadGeneral as any) * 10000) / 10000,
      ocupadoEnUnidad: Math.round(convertSquareMetersToArea(ocupadoM2, unidadGeneral as any) * 10000) / 10000,
      disponibleEnUnidad: Math.round(convertSquareMetersToArea(disponibleM2, unidadGeneral as any) * 10000) / 10000,
      lotesGanaderia: lotes.filter((l) => l.tipo === 'ganaderia'),
      lotesCultivos: lotes.filter((l) => l.tipo === 'agricultura'),
    };
  }, [finca, lotes, unidadGeneral]);

  const handleCambiarUnidadGeneral = async (nuevaUnidad: UnidadArea) => {
    setUnidadGeneral(nuevaUnidad);
    if (!finca) return;
    const areaActualM2 = finca.areaTotal
      ? convertAreaToSquareMeters(Number(finca.areaTotal), ((finca.unidadArea || 'hectareas') as any))
      : 0;
    if (areaActualM2 > 0) {
      const convertido =
        Math.round(convertSquareMetersToArea(areaActualM2, nuevaUnidad as any) * 10000) / 10000;
      setNuevaAreaTotal(String(convertido));
    }
    try {
      const res = await fincaService.actualizarDetalles(finca.id, {
        unidadArea: nuevaUnidad,
      });
      if (res?.success && res.data) {
        setFinca(res.data);
      }
    } catch {
      // Si el backend prefiere guardar junto con el tamaño, se enviará al actualizar
    }
  };

  const handleAmpliarFincaBasica = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!finca || guardandoAreaFinca) return;
    const valorNum = Number(nuevaAreaTotal);
    if (!Number.isFinite(valorNum) || valorNum <= 0) {
      setMensaje({
        tipo: 'error',
        texto: 'Ingresa un tamaño total de finca mayor a 0.',
      });
      return;
    }

    try {
      setGuardandoAreaFinca(true);
      setMensaje(null);
      const res = await fincaService.actualizarDetalles(finca.id, {
        areaTotal: valorNum,
        unidadArea: unidadGeneral,
      });
      if (res?.success && res.data) {
        setFinca(res.data);
        setMensaje({
          tipo: 'ok',
          texto: `Tamaño de la finca actualizado a ${valorNum} ${formatAreaUnitLabel(unidadGeneral)}.`,
        });
      }
    } catch (err: any) {
      setMensaje({
        tipo: 'error',
        texto: err?.response?.data?.message || 'No se pudo actualizar el tamaño de la finca',
      });
    } finally {
      setGuardandoAreaFinca(false);
    }
  };

  const handleSubmitLoteBasico = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!finca || guardandoLoteBasico) return;
    const areaNum = Number(formLoteBasico.area);
    if (!formLoteBasico.nombre.trim()) {
      setMensaje({ tipo: 'error', texto: 'Escribe el nombre del lote.' });
      return;
    }
    if (!Number.isFinite(areaNum) || areaNum <= 0) {
      setMensaje({ tipo: 'error', texto: 'La medida del lote debe ser mayor a 0.' });
      return;
    }

    try {
      setGuardandoLoteBasico(true);
      setMensaje(null);

      if (editandoLoteId) {
        const res = await fincaService.actualizarLote(editandoLoteId, {
          nombre: formLoteBasico.nombre.trim(),
          tipo: formLoteBasico.tipo,
          area: areaNum,
          unidad: unidadGeneral,
        });
        if (res?.success && res.data) {
          setLotes((prev) => prev.map((l) => (l.id === editandoLoteId ? res.data : l)));
          setEditandoLoteId(null);
          setFormLoteBasico({ nombre: '', tipo: 'agricultura', area: '' });
          setMensaje({ tipo: 'ok', texto: `Lote '${res.data.nombre}' actualizado.` });
        }
      } else {
        const res = await (fincaService.crearLote as any)(
          {
            nombre: formLoteBasico.nombre.trim(),
            tipo: formLoteBasico.tipo,
            area: areaNum,
            unidad: unidadGeneral,
          },
          finca.id
        );
        if (res?.success && res.data) {
          setLotes((prev) => [...prev, res.data]);
          setFormLoteBasico({ nombre: '', tipo: 'agricultura', area: '' });
          setMensaje({ tipo: 'ok', texto: `Lote '${res.data.nombre}' registrado.` });
        }
      }
    } catch (err: any) {
      setMensaje({
        tipo: 'error',
        texto: err?.response?.data?.message || 'Error al guardar el lote en Modo Básico',
      });
    } finally {
      setGuardandoLoteBasico(false);
    }
  };

  const iniciarEdicionBasica = (lote: Lote) => {
    setEditandoLoteId(lote.id);
    const m2 = obtenerAreaLoteM2(lote);
    const areaConvertida =
      m2 > 0
        ? Math.round(convertSquareMetersToArea(m2, unidadGeneral as any) * 10000) / 10000
        : Number(lote.area || 0);
    setFormLoteBasico({
      nombre: lote.nombre,
      tipo: lote.tipo,
      area: areaConvertida ? String(areaConvertida) : '',
    });
  };

  const handleGuardarPerimetro = async (geometria: any) => {
    const targetId = finca?.id ?? resolverFincaId();
    try {
      setMensaje(null);
      const res = await fincaService.actualizarPerimetro(
        geometria,
        undefined,
        targetId ?? undefined
      );
      if (res?.success) {
        if (res.data) {
          setFinca(res.data);
        } else {
          setFinca((prev) => (prev ? { ...prev, poligonoPerimetro: geometria } : prev));
        }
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
      if (editandoLoteId === id) {
        setEditandoLoteId(null);
      }
      setMensaje({ tipo: 'ok', texto: 'Lote eliminado de la finca.' });
    } catch (err: any) {
      setMensaje({
        tipo: 'error',
        texto: err?.response?.data?.message || 'Error al eliminar el lote',
      });
    }
  };

  const renderListaRamaBasica = (
    titulo: string,
    lista: Lote[],
    badgeClass: string,
    cardClass: string
  ) => (
    <div className={`p-4 rounded-xl border ${cardClass}`}>
      <div className="flex items-center justify-between mb-3">
        <h4 className="text-sm font-bold text-gray-900">{titulo}</h4>
        <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${badgeClass}`}>
          {lista.length} {lista.length === 1 ? 'lote' : 'lotes'}
        </span>
      </div>
      {lista.length === 0 ? (
        <p className="text-xs text-gray-500 py-3">Sin lotes registrados en esta rama.</p>
      ) : (
        <div className="space-y-2.5">
          {lista.map((lote) => {
            const m2 = obtenerAreaLoteM2(lote);
            const areaVal =
              m2 > 0
                ? Math.round(convertSquareMetersToArea(m2, unidadGeneral as any) * 10000) / 10000
                : Number(lote.area || 0);
            return (
              <div
                key={lote.id}
                className="bg-white rounded-lg border border-gray-200 p-3 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-gray-900 truncate">{lote.nombre}</p>
                  <p className="text-xs text-gray-600">
                    Medida:{' '}
                    <span className="font-semibold">
                      {areaVal} {formatAreaUnitLabel(unidadGeneral)}
                    </span>
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => iniciarEdicionBasica(lote)}
                    className="text-xs text-blue-600 hover:text-blue-800 font-medium"
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => handleEliminarLote(lote.id)}
                    className="text-xs text-red-600 hover:text-red-800 font-medium"
                  >
                    Eliminar
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <ProtectedRoute>
      <DashboardLayout>
        <div className="space-y-6">
          <Card
            title={
              esModoBasico
                ? 'Gestión de Área y Lotes (Modo Básico)'
                : 'Cartografía Satelital y Lotes de la Finca (Modo Avanzado)'
            }
            subtitle={
              finca
                ? `Finca: ${finca.nombre} • Modo ${esModoBasico ? 'Básico' : 'Avanzado'}`
                : 'Configuración de finca'
            }
            headerAction={
              !loading && finca && esModoAvanzado ? (
                <button
                  type="button"
                  onClick={() => setMostrarGuiaMapa(true)}
                  className="px-3.5 py-2 text-xs font-bold rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 shadow-sm transition flex items-center gap-1.5"
                >
                  <span>❓</span>
                  <span>Ayuda del mapa</span>
                </button>
              ) : undefined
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

            {!loading && finca && esModoBasico && (
              <div className="space-y-6">
                {/* Selector único de unidad general */}
                <div className="p-4 rounded-xl bg-gray-50 border border-gray-200 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-bold text-gray-900">Unidad de Medida General</h4>
                    <p className="text-xs text-gray-500">
                      Aplica a la finca y a todos sus lotes para evitar mezclas de unidades.
                    </p>
                  </div>
                  <select
                    value={unidadGeneral}
                    onChange={(e) => handleCambiarUnidadGeneral(e.target.value as UnidadArea)}
                    className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 bg-white font-medium"
                  >
                    <option value="hectareas">Hectáreas (ha)</option>
                    <option value="metros">Metros cuadrados (m²)</option>
                    <option value="kilometros">Kilómetros cuadrados (km²)</option>
                  </select>
                </div>

                {/* Resumen de área total, ocupada y disponible */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="p-4 rounded-xl bg-gray-50 border border-gray-200">
                    <p className="text-xs text-gray-500">Tamaño Total de la Finca</p>
                    <p className="text-xl font-bold text-gray-900 mt-1">
                      {resumenBasico.totalEnUnidad} {formatAreaUnitLabel(unidadGeneral)}
                    </p>
                  </div>
                  <div className="p-4 rounded-xl bg-blue-50/60 border border-blue-200">
                    <p className="text-xs text-blue-700">Espacio Asignado en Lotes</p>
                    <p className="text-xl font-bold text-blue-900 mt-1">
                      {resumenBasico.ocupadoEnUnidad} {formatAreaUnitLabel(unidadGeneral)}
                    </p>
                  </div>
                  <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200">
                    <p className="text-xs text-emerald-700">Espacio Disponible</p>
                    <p className="text-xl font-bold text-emerald-900 mt-1">
                      {resumenBasico.disponibleEnUnidad} {formatAreaUnitLabel(unidadGeneral)}
                    </p>
                  </div>
                </div>

                {/* Ampliar tamaño de la finca */}
                <form
                  onSubmit={handleAmpliarFincaBasica}
                  className="p-4 rounded-xl bg-white border border-gray-200 flex flex-wrap items-end gap-3"
                >
                  <div className="flex-1 min-w-[200px]">
                    <Input
                      label={`Ampliar o ajustar tamaño total (${formatAreaUnitLabel(unidadGeneral)})`}
                      type="number"
                      step="any"
                      min="0.0001"
                      value={nuevaAreaTotal}
                      onChange={(e) => setNuevaAreaTotal(e.target.value)}
                      required
                    />
                  </div>
                  <Button type="submit" loading={guardandoAreaFinca}>
                    Actualizar Tamaño Finca
                  </Button>
                </form>

                {/* Alta o edición de lote en Modo Básico */}
                <form
                  onSubmit={handleSubmitLoteBasico}
                  className="p-4 rounded-xl bg-gray-50 border border-gray-200 space-y-3"
                >
                  <h4 className="text-sm font-bold text-gray-900">
                    {editandoLoteId ? 'Editar Lote (Modo Básico)' : 'Registrar Nuevo Lote (Modo Básico)'}
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <Input
                      label="Nombre del lote"
                      placeholder="Ej. Potrero Norte"
                      value={formLoteBasico.nombre}
                      onChange={(e) =>
                        setFormLoteBasico({ ...formLoteBasico, nombre: e.target.value })
                      }
                      required
                    />
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Rama</label>
                      <select
                        value={formLoteBasico.tipo}
                        onChange={(e) =>
                          setFormLoteBasico({
                            ...formLoteBasico,
                            tipo: e.target.value as 'agricultura' | 'ganaderia',
                          })
                        }
                        className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 bg-white"
                      >
                        <option value="agricultura">Cultivos (Agricultura)</option>
                        <option value="ganaderia">Ganadería</option>
                      </select>
                    </div>
                    <Input
                      label={`Medida estimada (${formatAreaUnitLabel(unidadGeneral)})`}
                      type="number"
                      step="any"
                      min="0.0001"
                      placeholder="Ej. 2.5"
                      value={formLoteBasico.area}
                      onChange={(e) =>
                        setFormLoteBasico({ ...formLoteBasico, area: e.target.value })
                      }
                      required
                    />
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    {editandoLoteId && (
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => {
                          setEditandoLoteId(null);
                          setFormLoteBasico({ nombre: '', tipo: 'agricultura', area: '' });
                        }}
                      >
                        Cancelar
                      </Button>
                    )}
                    <Button type="submit" loading={guardandoLoteBasico}>
                      {editandoLoteId ? 'Guardar Cambios' : 'Agregar Lote'}
                    </Button>
                  </div>
                </form>

                {/* Lotes separados por Ganadería y Cultivos */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {renderListaRamaBasica(
                    'Lotes de Ganadería',
                    resumenBasico.lotesGanaderia,
                    'bg-amber-100 text-amber-900',
                    'bg-amber-50/40 border-amber-200'
                  )}
                  {renderListaRamaBasica(
                    'Lotes de Cultivos (Agricultura)',
                    resumenBasico.lotesCultivos,
                    'bg-green-100 text-green-900',
                    'bg-green-50/40 border-green-200'
                  )}
                </div>
              </div>
            )}

            {!loading && finca && !esModoBasico && (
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
                mostrarGuia={mostrarGuiaMapa}
                onCerrarGuia={() => setMostrarGuiaMapa(false)}
              />
            )}
          </Card>

          {!esModoBasico && (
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
          )}
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}

export default function ConfigurarMapaPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center min-h-screen bg-gray-50">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-green-600"></div>
        </div>
      }
    >
      <ConfigurarMapaContent />
    </Suspense>
  );
}
