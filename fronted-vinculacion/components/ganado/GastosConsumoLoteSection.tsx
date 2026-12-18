'use client';

import { useMemo } from 'react';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Table from '@/components/ui/Table';
import { Lote } from '@/services/finca.service';
import {
  ConsumoLote,
  ProductoConsumidoResumen,
  ProductoInventarioSaldo,
  ResumenConsumoPorLote,
} from '@/services/ganado.service';
import { FiDollarSign, FiLayers, FiPackage, FiPlus } from 'react-icons/fi';

interface GastosConsumoLoteSectionProps {
  lotesGanaderos: Lote[];
  selectedLoteId: string;
  onSelectLoteId: (loteId: string) => void;
  consumos: ConsumoLote[];
  productosInventario: ProductoInventarioSaldo[];
  porLote: ResumenConsumoPorLote[];
  loading: boolean;
  onOpenRegistroModal: (loteId?: number | null) => void;
}

const CATEGORIA_LABELS: Record<string, string> = {
  semillas: 'Semillas y plántulas',
  fertilizantes: 'Fertilizantes',
  plaguicidas: 'Plaguicidas',
  alimento: 'Alimento animal',
  veterinaria: 'Medicinas y veterinaria',
  herramientas: 'Herramientas',
  otro: 'Otro',
};

const money = (value: unknown) =>
  Number(value || 0).toLocaleString('es-EC', {
    style: 'currency',
    currency: 'USD',
  });

export default function GastosConsumoLoteSection({
  lotesGanaderos,
  selectedLoteId,
  onSelectLoteId,
  consumos,
  productosInventario,
  porLote,
  loading,
  onOpenRegistroModal,
}: GastosConsumoLoteSectionProps) {
  const loteSeleccionado = useMemo(
    () => lotesGanaderos.find((l) => String(l.id) === selectedLoteId) || null,
    [lotesGanaderos, selectedLoteId]
  );

  const consumosVisibles = useMemo(() => {
    if (selectedLoteId === 'todos') return consumos;
    return consumos.filter((c) => String(c.loteId) === selectedLoteId);
  }, [consumos, selectedLoteId]);

  const gastoAcumulado = useMemo(
    () =>
      Number(
        consumosVisibles
          .reduce((acc, c) => acc + Number(c.costoTotal || 0), 0)
          .toFixed(2)
      ),
    [consumosVisibles]
  );

  const productosResumen = useMemo<ProductoConsumidoResumen[]>(() => {
    const mapa = new Map<number, ProductoConsumidoResumen>();
    for (const c of consumosVisibles) {
      const pid = Number(c.productoInventarioId);
      const prev = mapa.get(pid) || {
        productoInventarioId: pid,
        nombre: c.productoInventario?.nombre || c.productoNombreSnapshot,
        categoria: c.productoInventario?.categoria || c.categoriaSnapshot || 'otro',
        unidad: c.productoInventario?.unidad || c.unidadSnapshot,
        cantidadTotal: 0,
        costoTotal: 0,
        costoUnitarioPromedio: 0,
        cantidadRegistros: 0,
      };
      prev.cantidadTotal = Number((prev.cantidadTotal + Number(c.cantidad || 0)).toFixed(3));
      prev.costoTotal = Number((prev.costoTotal + Number(c.costoTotal || 0)).toFixed(2));
      prev.cantidadRegistros += 1;
      prev.costoUnitarioPromedio =
        prev.cantidadTotal > 0
          ? Number((prev.costoTotal / prev.cantidadTotal).toFixed(4))
          : 0;
      mapa.set(pid, prev);
    }
    return Array.from(mapa.values()).sort((a, b) => b.costoTotal - a.costoTotal);
  }, [consumosVisibles]);

  const resumenPorLoteMap = useMemo(() => {
    const m = new Map<number, ResumenConsumoPorLote>();
    for (const item of porLote) {
      m.set(Number(item.loteId), item);
    }
    return m;
  }, [porLote]);

  const productosColumns = [
    {
      key: 'nombre',
      label: 'Producto utilizado',
      render: (_value: unknown, row: ProductoConsumidoResumen) => (
        <div>
          <div className="font-semibold text-slate-900 dark:text-white">{row.nombre}</div>
          <div className="text-xs text-slate-600 dark:text-slate-300">
            {CATEGORIA_LABELS[row.categoria] || row.categoria}
          </div>
        </div>
      ),
    },
    {
      key: 'cantidadTotal',
      label: 'Cantidad consumida',
      render: (_value: unknown, row: ProductoConsumidoResumen) => (
        <span className="font-semibold text-emerald-700 dark:text-emerald-300">
          {row.cantidadTotal} {row.unidad}
        </span>
      ),
    },
    {
      key: 'costoUnitarioPromedio',
      label: 'Costo unitario prom.',
      render: (_value: unknown, row: ProductoConsumidoResumen) => (
        <span className="text-slate-700 dark:text-slate-200">
          {money(row.costoUnitarioPromedio)} / {row.unidad}
        </span>
      ),
    },
    {
      key: 'costoTotal',
      label: 'Costo total',
      render: (value: number) => (
        <span className="font-bold text-slate-950 dark:text-white">{money(value)}</span>
      ),
    },
    {
      key: 'cantidadRegistros',
      label: 'Movimientos',
      render: (value: number) => (
        <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
          {value} {value === 1 ? 'registro' : 'registros'}
        </span>
      ),
    },
  ];

  const historialColumns = [
    {
      key: 'fecha',
      label: 'Fecha',
      render: (value: string) => (
        <span className="font-medium text-slate-900 dark:text-slate-100">{value}</span>
      ),
    },
    {
      key: 'loteNombreSnapshot',
      label: 'Lote',
      render: (_value: unknown, row: ConsumoLote) => (
        <div>
          <div className="font-semibold text-slate-900 dark:text-white">
            {row.lote?.nombre || row.loteNombreSnapshot}
          </div>
          {row.ganado?.identificacion && (
            <div className="text-xs text-slate-600 dark:text-slate-300">{row.ganado.identificacion}</div>
          )}
        </div>
      ),
    },
    {
      key: 'productoNombreSnapshot',
      label: 'Producto',
      render: (_value: unknown, row: ConsumoLote) => (
        <div>
          <div className="font-semibold text-slate-900 dark:text-white">
            {row.productoInventario?.nombre || row.productoNombreSnapshot}
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-300">
            {CATEGORIA_LABELS[row.productoInventario?.categoria || row.categoriaSnapshot || 'otro'] ||
              row.categoriaSnapshot ||
              'Insumo'}
          </div>
        </div>
      ),
    },
    {
      key: 'cantidad',
      label: 'Cantidad',
      render: (_value: unknown, row: ConsumoLote) => (
        <span className="inline-flex items-center rounded-full border border-emerald-300 bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-900 dark:border-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-200">
          {Number(row.cantidad)} {row.productoInventario?.unidad || row.unidadSnapshot}
        </span>
      ),
    },
    {
      key: 'costoUnitario',
      label: 'Costo unitario',
      render: (value: number | string) => (
        <span className="text-slate-700 dark:text-slate-200">{money(value)}</span>
      ),
    },
    {
      key: 'costoTotal',
      label: 'Costo total',
      render: (value: number | string) => (
        <span className="font-bold text-slate-950 dark:text-white">{money(value)}</span>
      ),
    },
    {
      key: 'observaciones',
      label: 'Descripción / Observación',
      render: (value: string | null | undefined) => (
        <span className="block max-w-[220px] whitespace-normal break-words text-xs text-slate-700 dark:text-slate-300">
          {value || '—'}
        </span>
      ),
    },
    {
      key: 'registradoPor',
      label: 'Registrado por',
      render: (_value: unknown, row: ConsumoLote) => (
        <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
          {row.registradoPor?.nombre || 'Usuario'}
        </span>
      ),
    },
  ];

  const handleOpenNew = () => {
    const loteIdNum =
      selectedLoteId !== 'todos' && Number(selectedLoteId) > 0
        ? Number(selectedLoteId)
        : lotesGanaderos[0]?.id ?? null;
    onOpenRegistroModal(loteIdNum);
  };

  return (
    <Card
      title="Gastos y Consumo del Lote"
      subtitle="Controla los recursos consumidos por cada lote desde el inventario general y su costo acumulado."
    >
      <div className="space-y-6">
        {/* Selector de lote y botón de nuevo consumo */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-100 p-4 dark:border-slate-700 dark:bg-slate-800/80">
          <div className="flex flex-wrap items-center gap-3">
            <label
              htmlFor="consumo-lote-selector"
              className="text-sm font-semibold text-slate-800 dark:text-slate-100"
            >
              Ver gastos del lote:
            </label>
            <select
              id="consumo-lote-selector"
              value={selectedLoteId}
              onChange={(e) => onSelectLoteId(e.target.value)}
              className="bg-white border border-slate-300 rounded-lg text-sm font-medium text-slate-900 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-green-500 cursor-pointer dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
            >
              <option value="todos">Todos los lotes ganaderos</option>
              {lotesGanaderos.map((lote) => (
                <option key={lote.id} value={String(lote.id)}>
                  {lote.nombre}
                </option>
              ))}
            </select>
          </div>

          <Button
            onClick={handleOpenNew}
            icon={<FiPlus />}
            disabled={lotesGanaderos.length === 0}
          >
            Registrar nuevo consumo
          </Button>
        </div>

        {/* Resumen de gastos y consumos */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 shadow-xs dark:border-emerald-700/80 dark:bg-emerald-950/60">
            <p className="text-xs font-bold uppercase tracking-wide text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
              <FiDollarSign className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-300 flex-shrink-0" />
              <span>
                {loteSeleccionado
                  ? `Gasto acumulado — ${loteSeleccionado.nombre}`
                  : 'Gasto acumulado (todos los lotes)'}
              </span>
            </p>
            <p className="mt-1.5 text-2xl font-extrabold text-emerald-950 dark:text-white">{money(gastoAcumulado)}</p>
            <p className="mt-1 text-xs font-medium text-emerald-800 dark:text-emerald-200/90">
              {consumosVisibles.length}{' '}
              {consumosVisibles.length === 1 ? 'movimiento registrado' : 'movimientos registrados'}
            </p>
          </div>

          <div className="rounded-xl border border-blue-300 bg-blue-50 p-4 shadow-xs dark:border-blue-700/80 dark:bg-blue-950/60">
            <p className="text-xs font-bold uppercase tracking-wide text-blue-900 dark:text-blue-200 flex items-center gap-1.5">
              <FiPackage className="h-3.5 w-3.5 text-blue-700 dark:text-blue-300 flex-shrink-0" />
              <span>Productos utilizados</span>
            </p>
            <p className="mt-1.5 text-2xl font-extrabold text-blue-950 dark:text-white">{productosResumen.length}</p>
            <p className="mt-1 text-xs font-medium text-blue-800 dark:text-blue-200/90">
              {productosInventario.filter((p) => Number(p.existencia) > 0).length} insumos con
              stock en inventario general
            </p>
          </div>

          <div className="rounded-xl border border-slate-300 bg-slate-100 p-4 shadow-xs dark:border-slate-700 dark:bg-slate-800/90">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <FiLayers className="h-3.5 w-3.5 text-slate-700 dark:text-slate-300 flex-shrink-0" />
              <span>Lotes con consumos</span>
            </p>
            <p className="mt-1.5 text-2xl font-extrabold text-slate-950 dark:text-white">
              {loteSeleccionado ? (consumosVisibles.length > 0 ? 1 : 0) : porLote.length}
            </p>
            <p className="mt-1 text-xs font-medium text-slate-700 dark:text-slate-300">
              De {lotesGanaderos.length}{' '}
              {lotesGanaderos.length === 1 ? 'lote ganadero' : 'lotes ganaderos'} activos
            </p>
          </div>
        </div>

        {/* Tarjetas rápidas por lote cuando se muestran todos los lotes */}
        {selectedLoteId === 'todos' && lotesGanaderos.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Resumen por lote</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {lotesGanaderos.map((lote) => {
                const resumenLote = resumenPorLoteMap.get(Number(lote.id));
                return (
                  <div
                    key={lote.id}
                    className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col justify-between gap-3 hover:border-emerald-400 transition-colors dark:border-slate-700 dark:bg-slate-800/90 dark:hover:border-emerald-500"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <button
                          type="button"
                          onClick={() => onSelectLoteId(String(lote.id))}
                          className="font-bold text-slate-900 hover:text-emerald-700 dark:text-white dark:hover:text-emerald-300 text-left"
                        >
                          {lote.nombre}
                        </button>
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                          {resumenLote
                            ? `${resumenLote.cantidadRegistros} ${resumenLote.cantidadRegistros === 1 ? 'consumo' : 'consumos'} · Último: ${resumenLote.ultimaFecha}`
                            : 'Sin consumos registrados'}
                        </p>
                      </div>
                      <span className="text-base font-bold text-emerald-700 dark:text-emerald-300">
                        {money(resumenLote?.gastoAcumulado || 0)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                      <button
                        type="button"
                        onClick={() => onSelectLoteId(String(lote.id))}
                        className="text-xs font-semibold text-slate-700 hover:text-emerald-700 dark:text-slate-300 dark:hover:text-emerald-300"
                      >
                        Ver detalle
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenRegistroModal(lote.id)}
                        className="text-xs font-bold text-emerald-700 hover:text-emerald-900 dark:text-emerald-300 dark:hover:text-emerald-200"
                      >
                        + Registrar consumo
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {loading ? (
          <div className="flex justify-center py-8">
            <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-green-600"></div>
          </div>
        ) : (
          <>
            {/* Productos utilizados y costos */}
            <div className="space-y-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Productos utilizados{loteSeleccionado ? ` — ${loteSeleccionado.nombre}` : ''}
              </h3>
              <Table
                columns={productosColumns}
                data={productosResumen}
                emptyMessage="No hay productos consumidos en la selección actual."
              />
            </div>

            {/* Historial de movimientos */}
            <div className="space-y-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Historial de consumos y gastos
              </h3>
              <Table
                columns={historialColumns}
                data={consumosVisibles}
                emptyMessage="Aún no hay movimientos de consumo registrados para este lote."
              />
            </div>
          </>
        )}
      </div>
    </Card>
  );
}
