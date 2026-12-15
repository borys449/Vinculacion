'use client';

import { useEffect, useState } from 'react';
import ProtectedRoute from '@/components/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import { inventarioService } from '@/services/inventario.service';
import { fincaService, Lote } from '@/services/finca.service';
import { contabilidadService, ProductoContable } from '@/services/contabilidad.service';

type ProductoInventario = { id: number; nombre: string; categoria: string; unidad: string; existencia: number; valorEstimado: number };
type ProduccionDisponible = { id: string; nombre: string; origen: string; lote: string | null; cantidadDisponible: number; unidad: string; categoria: string };
type ReporteItem = { id: number; nombre: string; producto?: string; lote?: string; ingresos: number | string; costosDirectos: number | string; costosIndirectos: number | string };
type Reportes = { resumen?: { ingresos?: number; egresos?: number; costosDirectos?: number; costosIndirectos?: number; ingresosSinAsignar?: number; egresosSinAsignar?: number; balance?: number }; porCiclo?: ReporteItem[]; porProducto?: ReporteItem[]; porLote?: ReporteItem[] };
type Inventario = { insumos: ProductoInventario[]; produccion: ProduccionDisponible[] };

const money = (value: unknown) => Number(value || 0).toLocaleString('es-EC', { style: 'currency', currency: 'USD' });
const apiMessage = (error: unknown, fallback: string) => {
  if (typeof error !== 'object' || error === null || !('response' in error)) return fallback;
  const response = error.response;
  if (typeof response !== 'object' || response === null || !('data' in response)) return fallback;
  const data = response.data;
  return typeof data === 'object' && data !== null && 'message' in data && typeof data.message === 'string' ? data.message : fallback;
};
export default function ContabilidadPage() {
  const [tab, setTab] = useState<'reportes' | 'inventarios'>('reportes');
  const [inventarios, setInventarios] = useState<Inventario>({ insumos: [], produccion: [] });
  const [productos, setProductos] = useState<ProductoContable[]>([]);
  const [lotes, setLotes] = useState<Lote[]>([]);
  const [reportes, setReportes] = useState<Reportes | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [fechaDesde, setFechaDesde] = useState('');
  const [fechaHasta, setFechaHasta] = useState('');
  const [filtroProducto, setFiltroProducto] = useState('');
  const [filtroLote, setFiltroLote] = useState('');

  useEffect(() => {
    let vigente = true;
    const params: Record<string, string> = {};
    if (fechaDesde) params.fechaDesde = fechaDesde;
    if (fechaHasta) params.fechaHasta = fechaHasta;
    if (filtroProducto) params.productoId = filtroProducto;
    if (filtroLote) params.loteId = filtroLote;
    Promise.all([contabilidadService.getCatalogos(), contabilidadService.getReportes(params), fincaService.getLotes()])
      .then((results) => {
        if (!vigente) return;
        setProductos(results[0].data.productos || []);
        setReportes(results[1].data || null);
        setLotes(results[2].data || []);
        setErrorMessage('');
      })
      .catch((error: unknown) => {
        if (vigente) setErrorMessage(apiMessage(error, 'No se pudo cargar la información contable.'));
      });
    return () => { vigente = false; };
  }, [fechaDesde, fechaHasta, filtroProducto, filtroLote]);

  useEffect(() => {
    if (tab !== 'inventarios') return;
    inventarioService.getInventarios().then((r) => setInventarios(r.data)).catch((e: unknown) => setErrorMessage(apiMessage(e, 'No se pudo cargar el inventario.')));
  }, [tab]);

  const report = reportes?.resumen || {};
  const ciclosFiltrados: ReporteItem[] = reportes?.porCiclo || [];
  const productosFiltrados: ReporteItem[] = reportes?.porProducto || [];
  const lotesFiltrados: ReporteItem[] = reportes?.porLote || [];

  return (
    <ProtectedRoute>
      <DashboardLayout>
        <main className="p-4 md:p-8 space-y-6">
          <header className="flex flex-col md:flex-row md:items-end md:justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-green-700">Gestión financiera agropecuaria</p>
              <h1 className="text-3xl font-bold text-gray-900">Contabilidad</h1>
              <p className="mt-1 text-sm text-gray-500">Consulta reportes y existencias de esta finca.</p>
            </div>
            <div className="flex gap-2">
              <button onClick={() => setTab('reportes')} className={`rounded-lg px-4 py-2 text-sm font-semibold ${tab === 'reportes' ? 'bg-green-700 text-white' : 'bg-white text-gray-700 border'}`}>Reportes</button>
              <button onClick={() => setTab('inventarios')} className={`rounded-lg px-4 py-2 text-sm font-semibold ${tab === 'inventarios' ? 'bg-green-700 text-white' : 'bg-white text-gray-700 border'}`}>Inventarios</button>
            </div>
          </header>

          {errorMessage && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{errorMessage}<button className="ml-3 font-bold" onClick={() => setErrorMessage('')}>Cerrar</button></div>}
          {tab === 'reportes' ? (
            <div className="space-y-6">
              <Card title="Filtros de reportes" subtitle="Todos los totales y resultados respetan los filtros. Los montos sin asignar se muestran en el resumen de finca sin filtros de producto o lote.">
                <div className="grid gap-3 p-5 md:grid-cols-2 lg:grid-cols-4">
                  <label className="text-xs font-semibold text-gray-600">Desde<input type="date" value={fechaDesde} onChange={(e) => setFechaDesde(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm" /></label>
                  <label className="text-xs font-semibold text-gray-600">Hasta<input type="date" value={fechaHasta} onChange={(e) => setFechaHasta(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm" /></label>
                  <label className="text-xs font-semibold text-gray-600">Producto<select value={filtroProducto} onChange={(e) => setFiltroProducto(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"><option value="">Todos</option>{productos.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></label>
                  <label className="text-xs font-semibold text-gray-600">Lote<select value={filtroLote} onChange={(e) => setFiltroLote(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"><option value="">Todos</option>{lotes.map((l) => <option key={l.id} value={l.id}>{l.nombre}</option>)}</select></label>
                </div>
              </Card>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {[
                  ['Ingresos', report.ingresos, 'text-green-700'], ['Egresos', report.egresos, 'text-red-700'],
                  ['Costos asignados', Number(report.costosDirectos) + Number(report.costosIndirectos), 'text-orange-700'], ['Balance', report.balance, 'text-blue-700'],
                ].map(([label, value, color]) => <div key={String(label)} className="rounded-xl border bg-white p-5 shadow-sm"><p className="text-sm text-gray-500">{label}</p><p className={`mt-2 text-2xl font-bold ${color}`}>{money(value)}</p></div>)}
              </div>
              {(Number(report.ingresosSinAsignar) > 0 || Number(report.egresosSinAsignar) > 0) && <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">Hay {money(Number(report.ingresosSinAsignar) + Number(report.egresosSinAsignar))} sin asignar a ciclos. El margen por producto y lote es parcial hasta completar esas asignaciones.</div>}
              <div className="grid gap-6 xl:grid-cols-2">
                <Card title="Resultado por producto"><div className="divide-y p-5">{productosFiltrados.length ? productosFiltrados.map((p) => <div key={p.id} className="flex justify-between gap-3 py-3 text-sm"><div><strong>{p.nombre}</strong><p className="text-xs text-gray-500">Costos directos {money(p.costosDirectos)} · indirectos {money(p.costosIndirectos)}</p></div><div className="text-right"><p>Ingresos {money(p.ingresos)}</p><strong>Margen asignado {money(Number(p.ingresos) - Number(p.costosDirectos) - Number(p.costosIndirectos))}</strong></div></div>) : <p className="text-sm text-gray-500">No hay datos para los filtros elegidos.</p>}</div></Card>
                <Card title="Resultado por lote"><div className="divide-y p-5">{lotesFiltrados.length ? lotesFiltrados.map((l) => <div key={l.id} className="flex justify-between gap-3 py-3 text-sm"><div><strong>{l.nombre}</strong><p className="text-xs text-gray-500">Directos {money(l.costosDirectos)} · indirectos {money(l.costosIndirectos)}</p></div><div className="text-right"><p>Ingresos {money(l.ingresos)}</p><strong>Margen asignado {money(Number(l.ingresos) - Number(l.costosDirectos) - Number(l.costosIndirectos))}</strong></div></div>) : <p className="text-sm text-gray-500">No hay datos por lote para los filtros elegidos.</p>}</div></Card>
              </div>
              <Card title="Ciclos productivos"><div className="divide-y p-5">{ciclosFiltrados.length ? ciclosFiltrados.map((c) => <div key={c.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm"><div><strong>{c.nombre}</strong><p className="text-xs text-gray-500">{c.producto} · {c.lote}</p></div><div className="text-right">Ingresos {money(c.ingresos)} · Costos {money(Number(c.costosDirectos) + Number(c.costosIndirectos))}<p className="font-semibold">Margen {money(Number(c.ingresos) - Number(c.costosDirectos) - Number(c.costosIndirectos))}</p></div></div>) : <p className="text-sm text-gray-500">No hay ciclos con operaciones para los filtros elegidos.</p>}</div></Card>
            </div>
          ) : (
            <div className="grid gap-6 xl:grid-cols-2">
              <Card title="Insumos comprados" subtitle="Existencias actuales de fertilizantes, alimentos, medicinas y otros materiales.">
                <div className="divide-y p-5">{inventarios.insumos?.length ? inventarios.insumos.map((p) => <div key={p.id} className="flex justify-between gap-3 py-3 text-sm"><div><strong>{p.nombre}</strong><p className="text-xs capitalize text-gray-500">{String(p.categoria).replace('_', ' ')} · {p.unidad}</p></div><div className="text-right"><strong>{p.existencia} {p.unidad}</strong><p className="text-xs text-gray-500">Valor estimado {money(p.valorEstimado)}</p></div></div>) : <p className="text-sm text-gray-500">Todavía no hay insumos comprados. Registra una compra en Movimientos.</p>}</div>
              </Card>
              <Card title="Productos producidos y ganado disponible" subtitle="Las cosechas y producciones se toman de Registros; los animales, del inventario Ganado.">
                <div className="divide-y p-5">{inventarios.produccion?.length ? inventarios.produccion.map((p) => <div key={p.id} className="flex justify-between gap-3 py-3 text-sm"><div><strong>{p.nombre}</strong><p className="text-xs text-gray-500">{p.origen}{p.lote ? ` · ${p.lote}` : ''}</p></div><div className="text-right"><strong>{p.cantidadDisponible} {p.unidad}</strong><p className="text-xs capitalize text-gray-500">{p.categoria}</p></div></div>) : <p className="text-sm text-gray-500">No hay producción registrada o ganado activo disponible.</p>}</div>
              </Card>
              <div className="xl:col-span-2"><a href="/movimientos" className="text-sm font-semibold text-green-800 underline">Registrar compras o ventas →</a></div>
            </div>
          )}
        </main>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
