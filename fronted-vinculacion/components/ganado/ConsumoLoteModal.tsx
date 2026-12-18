'use client';

import { FormEvent, useMemo, useState } from 'react';
import Link from 'next/link';
import { isAxiosError } from 'axios';
import toast from 'react-hot-toast';
import Modal from '@/components/ui/Modal';
import Button from '@/components/ui/Button';
import Input, { Select, TextArea } from '@/components/ui/Input';
import Table from '@/components/ui/Table';
import { Lote } from '@/services/finca.service';
import {
  ConsumoLote,
  Ganado,
  ProductoConsumidoResumen,
  ProductoInventarioSaldo,
  ganadoService,
} from '@/services/ganado.service';
import { FiAlertCircle, FiDollarSign, FiPackage, FiPlus } from 'react-icons/fi';

interface ConsumoLoteModalProps {
  isOpen: boolean;
  onClose: () => void;
  fincaId: number | null;
  lotesGanaderos: Lote[];
  ganadoTarget: Ganado | null;
  initialLoteId?: number | null;
  productosInventario: ProductoInventarioSaldo[];
  consumos: ConsumoLote[];
  onSuccess: () => Promise<void> | void;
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

const generarOperacionId = () => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `consumo-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
};

const hoyISO = () => new Date().toISOString().slice(0, 10);

const money = (value: unknown) =>
  Number(value || 0).toLocaleString('es-EC', {
    style: 'currency',
    currency: 'USD',
  });

const redondearDinero = (value: number) =>
  Math.round((value + Math.sign(value) * 1e-12) * 100) / 100;

const getErrorMessage = (error: unknown): string => {
  if (isAxiosError<{ message?: string }>(error)) {
    return error.response?.data?.message || error.message;
  }
  return error instanceof Error ? error.message : 'Error desconocido';
};

function ConsumoLoteModalContent({
  onClose,
  fincaId,
  lotesGanaderos,
  ganadoTarget,
  initialLoteId,
  productosInventario,
  consumos,
  onSuccess,
}: Omit<ConsumoLoteModalProps, 'isOpen'>) {
  const productosOrdenados = useMemo(
    () =>
      [...productosInventario].sort((a, b) => {
        const aStock = Number(a.existencia) > 0 ? 1 : 0;
        const bStock = Number(b.existencia) > 0 ? 1 : 0;
        if (aStock !== bStock) return bStock - aStock;
        return a.nombre.localeCompare(b.nombre, 'es');
      }),
    [productosInventario]
  );

  const lotePorDefecto =
    ganadoTarget?.loteId ??
    ganadoTarget?.lote?.id ??
    initialLoteId ??
    lotesGanaderos[0]?.id ??
    '';

  const productoPorDefecto =
    productosOrdenados.find((p) => Number(p.existencia) > 0)?.id ??
    productosOrdenados[0]?.id ??
    '';

  const [selectedLoteId, setSelectedLoteId] = useState<string>(
    lotePorDefecto ? String(lotePorDefecto) : ''
  );
  const [selectedProductoId, setSelectedProductoId] = useState<string>(
    productoPorDefecto ? String(productoPorDefecto) : ''
  );
  const [fecha, setFecha] = useState<string>(hoyISO);
  const [cantidad, setCantidad] = useState<string>('');
  const [observaciones, setObservaciones] = useState<string>('');
  const [operacionId, setOperacionId] = useState<string>(generarOperacionId);
  const [formError, setFormError] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);

  const loteSeleccionado = useMemo(
    () => lotesGanaderos.find((l) => String(l.id) === selectedLoteId) || null,
    [lotesGanaderos, selectedLoteId]
  );

  const productoSeleccionado = useMemo(
    () => productosOrdenados.find((p) => String(p.id) === selectedProductoId) || null,
    [productosOrdenados, selectedProductoId]
  );

  const disponibleProducto = productoSeleccionado
    ? Number(productoSeleccionado.existencia || 0)
    : 0;
  const valorDisponibleProducto = productoSeleccionado
    ? Math.max(0, Number(productoSeleccionado.valorEstimado || 0))
    : 0;
  const costoUnitarioProducto = productoSeleccionado
    ? Number(productoSeleccionado.costoUnitario || 0)
    : 0;

  const cantidadNumerica = Number(cantidad);
  const costoEstimadoConsumo =
    Number.isFinite(cantidadNumerica) && cantidadNumerica > 0 && disponibleProducto > 0
      ? Math.abs(cantidadNumerica - disponibleProducto) <= 1e-6
        ? redondearDinero(valorDisponibleProducto)
        : redondearDinero(cantidadNumerica * (valorDisponibleProducto / disponibleProducto))
      : 0;

  const historialLote = useMemo(() => {
    if (!selectedLoteId) return consumos;
    return consumos.filter((c) => String(c.loteId) === selectedLoteId);
  }, [consumos, selectedLoteId]);

  const gastoAcumuladoLote = useMemo(
    () =>
      Number(
        historialLote
          .reduce((acc, item) => acc + Number(item.costoTotal || 0), 0)
          .toFixed(2)
      ),
    [historialLote]
  );

  const productosResumenLote = useMemo<ProductoConsumidoResumen[]>(() => {
    const mapa = new Map<number, ProductoConsumidoResumen>();
    for (const c of historialLote) {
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
  }, [historialLote]);

  const hayStockGeneral = productosOrdenados.some((p) => Number(p.existencia) > 0);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setFormError('');

    const loteIdNum = Number(selectedLoteId);
    if (!Number.isInteger(loteIdNum) || loteIdNum <= 0) {
      setFormError('Selecciona un lote ganadero válido.');
      return;
    }

    const productoIdNum = Number(selectedProductoId);
    if (!Number.isInteger(productoIdNum) || productoIdNum <= 0 || !productoSeleccionado) {
      setFormError('Selecciona un producto existente del inventario general.');
      return;
    }

    if (!fecha) {
      setFormError('Indica la fecha del consumo.');
      return;
    }

    const cant = Number(cantidad);
    if (!Number.isFinite(cant) || cant <= 0) {
      setFormError('La cantidad utilizada debe ser mayor a cero.');
      return;
    }

    if (disponibleProducto <= 0) {
      setFormError(
        `No hay existencias disponibles de ${productoSeleccionado.nombre}. Registra primero una compra en Movimientos.`
      );
      return;
    }

    if (cant - disponibleProducto > 1e-6) {
      setFormError(
        `No puedes registrar ${cant} ${productoSeleccionado.unidad} porque solo hay ${disponibleProducto} ${productoSeleccionado.unidad} disponibles en el inventario.`
      );
      return;
    }

    try {
      setSubmitting(true);
      const ganadoAsociadoId =
        ganadoTarget &&
        Number(ganadoTarget.loteId ?? ganadoTarget.lote?.id) === loteIdNum
          ? ganadoTarget.id
          : null;

      await ganadoService.registrarConsumoLote({
        loteId: loteIdNum,
        ganadoId: ganadoAsociadoId,
        productoInventarioId: productoIdNum,
        fecha,
        cantidad: Number(cant.toFixed(3)),
        observaciones: observaciones.trim() || undefined,
        operacionId,
        fincaId,
      });

      toast.success(
        `Consumo de ${Number(cant.toFixed(3))} ${productoSeleccionado.unidad} de ${productoSeleccionado.nombre} registrado y descontado del inventario.`
      );
      setCantidad('');
      setObservaciones('');
      setOperacionId(generarOperacionId());
      await onSuccess();
    } catch (error: unknown) {
      const msg = getErrorMessage(error);
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const columns = [
    {
      key: 'fecha',
      label: 'Fecha',
      render: (value: string) => (
        <span className="font-medium text-slate-900 dark:text-slate-100">{value}</span>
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
        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-900 dark:border-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-200">
          {Number(row.cantidad)} {row.productoInventario?.unidad || row.unidadSnapshot}
        </span>
      ),
    },
    {
      key: 'costoUnitario',
      label: 'Costo unit.',
      render: (value: number | string) => (
        <span className="text-xs font-medium text-slate-700 dark:text-slate-200">{money(value)}</span>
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
      label: 'Observaciones',
      render: (value: string | null | undefined) => (
        <span className="block max-w-[200px] whitespace-normal break-words text-xs text-slate-700 dark:text-slate-300">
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

  const modalTitle = loteSeleccionado
    ? `Gastos y Consumo del Lote — ${loteSeleccionado.nombre}`
    : 'Gastos y Consumo del Lote';

  return (
    <Modal isOpen onClose={onClose} title={modalTitle} size="xl">
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div
            className={`rounded-xl border p-4 shadow-xs ${
              disponibleProducto > 0
                ? 'border-emerald-300 bg-emerald-50 dark:border-emerald-700/80 dark:bg-emerald-950/60'
                : 'border-amber-300 bg-amber-50 dark:border-amber-700/80 dark:bg-amber-950/60'
            }`}
          >
            <p
              className={`text-xs font-bold uppercase tracking-wide ${
                disponibleProducto > 0
                  ? 'text-emerald-900 dark:text-emerald-200'
                  : 'text-amber-900 dark:text-amber-200'
              }`}
            >
              Disponible en inventario
            </p>
            <p
              className={`mt-1.5 text-2xl font-extrabold ${
                disponibleProducto > 0
                  ? 'text-emerald-950 dark:text-white'
                  : 'text-amber-950 dark:text-amber-100'
              }`}
            >
              {productoSeleccionado
                ? `${disponibleProducto} ${productoSeleccionado.unidad}`
                : 'Sin producto'}
            </p>
            <p
              className={`mt-1 text-xs font-medium ${
                disponibleProducto > 0
                  ? 'text-emerald-800 dark:text-emerald-200/90'
                  : 'text-amber-800 dark:text-amber-200/90'
              }`}
            >
              {productoSeleccionado
                ? `Costo unitario: ${money(costoUnitarioProducto)} / ${productoSeleccionado.unidad}`
                : 'Selecciona un producto del inventario'}
            </p>
          </div>

          <div className="rounded-xl border border-blue-300 bg-blue-50 p-4 shadow-xs dark:border-blue-700/80 dark:bg-blue-950/60">
            <p className="text-xs font-bold uppercase tracking-wide text-blue-900 dark:text-blue-200">
              Costo estimado del consumo
            </p>
            <p className="mt-1.5 text-2xl font-extrabold text-blue-950 dark:text-white">
              {money(costoEstimadoConsumo)}
            </p>
            <p className="mt-1 text-xs font-medium text-blue-800 dark:text-blue-200/90">
              {cantidadNumerica > 0 && productoSeleccionado
                ? `${cantidadNumerica} ${productoSeleccionado.unidad} × ${money(costoUnitarioProducto)}`
                : 'Calculado automáticamente según inventario'}
            </p>
          </div>

          <div className="rounded-xl border border-slate-300 bg-slate-100 p-4 shadow-xs dark:border-slate-700 dark:bg-slate-800/90">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">
              Gasto acumulado del lote
            </p>
            <p className="mt-1.5 text-2xl font-extrabold text-slate-950 dark:text-white">
              {money(gastoAcumuladoLote)}
            </p>
            <p className="mt-1 text-xs font-medium text-slate-700 dark:text-slate-300">
              {historialLote.length}{' '}
              {historialLote.length === 1 ? 'movimiento' : 'movimientos'} en{' '}
              {loteSeleccionado?.nombre || 'este lote'}
            </p>
          </div>
        </div>

        {!hayStockGeneral && (
          <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-100">
            <FiAlertCircle className="h-5 w-5 text-amber-700 dark:text-amber-300 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">
                No hay insumos con existencias disponibles en el inventario general.
              </p>
              <p className="mt-1 text-xs text-amber-900 dark:text-amber-200">
                Para registrar consumos de alimento, balanceado, vitaminas, medicamentos, agua u
                otros insumos en los lotes, primero registra una compra en{' '}
                <Link
                  href="/movimientos"
                  className="font-semibold underline hover:text-amber-950 dark:hover:text-white"
                >
                  Movimientos de inventario
                </Link>
                .
              </p>
            </div>
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-xl border border-slate-300 bg-slate-50 p-5 dark:border-slate-700 dark:bg-slate-800/80"
        >
          <div className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
            <FiPlus className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
            <span>Registrar gasto / consumo del lote</span>
          </div>

          {formError && (
            <div
              role="alert"
              className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm font-medium text-red-800 dark:border-red-700 dark:bg-red-950/70 dark:text-red-200"
            >
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Select
              label="Lote ganadero"
              value={selectedLoteId}
              onChange={(e) => {
                setSelectedLoteId(e.target.value);
                setFormError('');
              }}
              options={[
                { value: '', label: 'Selecciona un lote...' },
                ...lotesGanaderos.map((l) => ({
                  value: String(l.id),
                  label: l.nombre,
                })),
              ]}
              required
            />

            <Select
              label="Producto del inventario general"
              value={selectedProductoId}
              onChange={(e) => {
                setSelectedProductoId(e.target.value);
                setFormError('');
              }}
              options={[
                {
                  value: '',
                  label:
                    productosOrdenados.length === 0
                      ? 'Sin productos en inventario'
                      : 'Selecciona un producto...',
                },
                ...productosOrdenados.map((p) => ({
                  value: String(p.id),
                  label: `${p.nombre} (${p.existencia} ${p.unidad} disp. · ${money(p.costoUnitario)}/${p.unidad})`,
                })),
              ]}
              required
            />

            <Input
              label="Fecha del consumo"
              type="date"
              value={fecha}
              onChange={(e) => {
                setFecha(e.target.value);
                setFormError('');
              }}
              required
            />

            <div>
              <Input
                label={`Cantidad utilizada${productoSeleccionado ? ` (${productoSeleccionado.unidad})` : ''}`}
                type="number"
                min="0.001"
                step="0.001"
                max={disponibleProducto > 0 ? disponibleProducto : undefined}
                placeholder="Ej: 15"
                value={cantidad}
                onChange={(e) => {
                  setCantidad(e.target.value);
                  setFormError('');
                }}
                required
              />
              {productoSeleccionado && (
                <p className="mt-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                  {disponibleProducto > 0
                    ? `Quedarán ${Math.max(0, Number((disponibleProducto - (Number.isFinite(cantidadNumerica) && cantidadNumerica > 0 ? cantidadNumerica : 0)).toFixed(3)))} ${productoSeleccionado.unidad} en inventario.`
                    : 'Este producto no tiene existencias disponibles actualmente.'}
                </p>
              )}
            </div>
          </div>

          <TextArea
            label="Descripción u observación (opcional)"
            placeholder="Ej: Ración diaria de balanceado, aplicación de vitaminas, suministro de agua..."
            rows={2}
            value={observaciones}
            onChange={(e) => setObservaciones(e.target.value)}
            maxLength={500}
          />

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <FiDollarSign className="h-4 w-4 text-emerald-700 dark:text-emerald-400 flex-shrink-0" />
              <span>
                El inventario general es compartido entre todos los lotes y se descuenta de forma
                atómica al guardar.
              </span>
            </div>
            <Button
              type="submit"
              variant="primary"
              loading={submitting}
              disabled={!hayStockGeneral || disponibleProducto <= 0 || lotesGanaderos.length === 0}
            >
              Guardar consumo
            </Button>
          </div>
        </form>

        {productosResumenLote.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <FiPackage className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
              <span>Productos utilizados en {loteSeleccionado?.nombre || 'este lote'}</span>
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {productosResumenLote.map((prod) => (
                <div
                  key={prod.productoInventarioId}
                  className="rounded-lg border border-slate-200 bg-white p-3.5 flex items-center justify-between gap-2 dark:border-slate-700 dark:bg-slate-800/90"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-sm text-slate-900 dark:text-white truncate">{prod.nombre}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {prod.cantidadTotal} {prod.unidad} · {money(prod.costoUnitarioPromedio)}/
                      {prod.unidad}
                    </p>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <p className="text-sm font-bold text-emerald-800 dark:text-emerald-300">{money(prod.costoTotal)}</p>
                    <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                      {prod.cantidadRegistros} {prod.cantidadRegistros === 1 ? 'reg.' : 'regs.'}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
              Historial de consumos y gastos del lote
            </h4>
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Total acumulado:{' '}
              <strong className="text-slate-950 dark:text-white">{money(gastoAcumuladoLote)}</strong>
            </span>
          </div>
          <Table
            columns={columns}
            data={historialLote}
            emptyMessage="Aún no se han registrado consumos ni gastos para este lote."
          />
        </div>
      </div>
    </Modal>
  );
}

export default function ConsumoLoteModal({ isOpen, ...props }: ConsumoLoteModalProps) {
  if (!isOpen) return null;
  const resetKey = `${props.ganadoTarget?.id ?? 'none'}-${props.initialLoteId ?? 'none'}`;
  return <ConsumoLoteModalContent key={resetKey} {...props} />;
}
