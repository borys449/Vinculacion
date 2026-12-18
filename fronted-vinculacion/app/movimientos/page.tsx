'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import ProtectedRoute from '@/components/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import { inventarioService } from '@/services/inventario.service';

type Tipo = 'compra' | 'venta' | 'consumo';
type Linea = { key: string; nombre: string; categoria: string; unidad: string; fuente: string; fuenteId: string; cantidad: string; precioUnitario: string };
type ProductoInsumo = { id: number; nombre: string; categoria: string; unidad: string; existencia: number; valorEstimado: number };
type ProductoDisponible = { id: string; fuente: 'registro' | 'ganado'; registroId?: number; ganadoId?: number; nombre: string; categoria: string; cantidadDisponible: number; unidad: string; lote: string | null; origen: string };
type Inventarios = { insumos: ProductoInsumo[]; produccion: ProductoDisponible[] };
type Movimiento = { id: number; tipo: Tipo; fecha: string; contraparte?: string | null; importeTotal: number; detalles?: Array<{ nombreSnapshot: string; cantidad: number; unidad: string }> };
const nuevaLinea = (): Linea => ({ key: `${Date.now()}-${Math.random()}`, nombre: '', categoria: 'fertilizantes', unidad: 'kg', fuente: '', fuenteId: '', cantidad: '', precioUnitario: '' });
const categorias = [['semillas', 'Semillas y plántulas'], ['fertilizantes', 'Fertilizantes'], ['plaguicidas', 'Plaguicidas'], ['alimento', 'Alimento animal'], ['veterinaria', 'Veterinaria'], ['herramientas', 'Herramientas'], ['otro', 'Otro']];
const money = (n: unknown) => Number(n || 0).toLocaleString('es-EC', { style: 'currency', currency: 'USD' });
const apiMessage = (error: unknown, fallback: string) => {
  if (typeof error !== 'object' || error === null || !('response' in error)) return fallback;
  const response = error.response;
  if (typeof response !== 'object' || response === null || !('data' in response)) return fallback;
  const data = response.data;
  return typeof data === 'object' && data !== null && 'message' in data && typeof data.message === 'string' ? data.message : fallback;
};

export default function MovimientosPage() {
  const [tipo, setTipo] = useState<Tipo>('compra');
  const [fecha, setFecha] = useState(new Date().toISOString().slice(0, 10));
  const [contraparte, setContraparte] = useState('');
  const [comprobante, setComprobante] = useState('');
  const [lineas, setLineas] = useState<Linea[]>([nuevaLinea()]);
  const [inventarios, setInventarios] = useState<Inventarios>({ insumos: [], produccion: [] });
  const [movimientos, setMovimientos] = useState<Movimiento[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const cargar = useCallback(async () => {
    try {
      const [stock, history] = await Promise.all([inventarioService.getInventarios(), inventarioService.getMovimientos()]);
      setInventarios(stock.data); setMovimientos(history.data || []);
    } catch (e: unknown) { setError(apiMessage(e, 'No fue posible cargar inventarios.')); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => {
    let vigente = true;
    Promise.all([inventarioService.getInventarios(), inventarioService.getMovimientos()])
      .then(([stock, history]) => {
        if (!vigente) return;
        setInventarios(stock.data);
        setMovimientos(history.data || []);
      })
      .catch((error: unknown) => {
        if (vigente) setError(apiMessage(error, 'No fue posible cargar inventarios.'));
      })
      .finally(() => { if (vigente) setLoading(false); });
    return () => { vigente = false; };
  }, []);
  const update = (key: string, patch: Partial<Linea>) => setLineas((prev) => prev.map((l) => l.key === key ? { ...l, ...patch } : l));
  const seleccionarOrigen = (linea: Linea, id: string) => {
    const source = inventarios.produccion.find((x) => x.id === id);
    update(linea.key, { fuenteId: id, fuente: source?.fuente || '', nombre: source ? `${source.nombre} · ${source.origen}` : '', unidad: source?.unidad || 'kg', cantidad: source?.fuente === 'ganado' ? '1' : '', precioUnitario: '' });
  };
  const guardar = async (event: FormEvent) => {
    event.preventDefault(); setError(''); setOk(''); setSaving(true);
    try {
      await inventarioService.createMovimiento({ tipo, fecha, contraparte, comprobante, detalles: lineas.map((l) => tipo === 'compra'
        ? { nombre: l.nombre, categoria: l.categoria, unidad: l.unidad, cantidad: Number(l.cantidad), precioUnitario: Number(l.precioUnitario) }
        : { fuente: l.fuente, registroId: l.fuente === 'registro' ? Number(l.fuenteId.replace('registro-', '')) : undefined, ganadoId: l.fuente === 'ganado' ? Number(l.fuenteId.replace('ganado-', '')) : undefined, nombreSnapshot: l.nombre.split(' · ')[0], unidad: l.unidad, cantidad: Number(l.cantidad), precioUnitario: Number(l.precioUnitario) }) });
      setOk(`${tipo === 'compra' ? 'Compra' : 'Venta'} registrada.`); setLineas([nuevaLinea()]); setContraparte(''); setComprobante(''); await cargar();
    } catch (e: unknown) { setError(apiMessage(e, 'No fue posible guardar el movimiento.')); }
    finally { setSaving(false); }
  };
  const total = lineas.reduce((sum, l) => sum + Number(l.cantidad || 0) * Number(l.precioUnitario || 0), 0);
  return <ProtectedRoute><DashboardLayout><div className="mx-auto max-w-6xl space-y-6">
    <div><h1 className="text-2xl font-bold text-gray-900">Movimientos de inventario</h1><p className="mt-1 text-sm text-gray-600">Registra compras de insumos y ventas de productos que ya existen en la finca.</p></div>
    <div className="flex flex-wrap gap-2" role="group" aria-label="Tipo de movimiento">
      {(['compra', 'venta'] as Tipo[]).map((option) => <button key={option} type="button" aria-pressed={tipo === option} onClick={() => { setTipo(option); setLineas([nuevaLinea()]); }} className={`rounded-lg border-2 px-5 py-2 font-bold transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-700 focus:ring-offset-2 ${tipo === option ? 'border-emerald-950 bg-emerald-900 text-white shadow-md' : 'border-slate-600 bg-white text-slate-950 hover:bg-slate-100'}`}>{option === 'compra' ? 'Compras' : 'Ventas'}</button>)}
    </div>
    {error && <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</div>}{ok && <div role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-800">{ok}</div>}
    <Card title={tipo === 'compra' ? 'Registrar compra de insumos' : 'Registrar venta de producción'} subtitle={tipo === 'compra' ? 'Los insumos comprados se agregan al inventario de la finca y a los egresos contables.' : 'Solo se puede vender producción registrada o ganado activo disponible.'}>
      <form onSubmit={guardar} className="space-y-5 p-5">
        <div className="grid gap-3 sm:grid-cols-3"><label className="text-sm">Fecha<input required type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2" /></label><label className="text-sm">{tipo === 'compra' ? 'Proveedor' : 'Cliente'}<input value={contraparte} onChange={(e) => setContraparte(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2" /></label><label className="text-sm">Comprobante<input value={comprobante} onChange={(e) => setComprobante(e.target.value)} placeholder="Factura o recibo" className="mt-1 w-full rounded-lg border px-3 py-2" /></label></div>
        {lineas.map((linea, idx) => <section key={linea.key} className="space-y-3 rounded-xl border p-4"><div className="flex justify-between"><strong>Línea {idx + 1}</strong>{lineas.length > 1 && <button type="button" onClick={() => setLineas(lineas.filter((l) => l.key !== linea.key))} className="text-sm text-red-700">Quitar</button>}</div>
          {tipo === 'compra' ? <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"><label className="text-sm">Categoría<select value={linea.categoria} onChange={(e) => update(linea.key, { categoria: e.target.value })} className="mt-1 w-full rounded-lg border px-3 py-2">{categorias.map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select></label><label className="text-sm">Nombre del insumo<input required value={linea.nombre} onChange={(e) => update(linea.key, { nombre: e.target.value })} placeholder="Ej.: Urea, balanceado…" className="mt-1 w-full rounded-lg border px-3 py-2" /></label><label className="text-sm">Cantidad<input required min="0.001" step="0.001" type="number" value={linea.cantidad} onChange={(e) => update(linea.key, { cantidad: e.target.value })} className="mt-1 w-full rounded-lg border px-3 py-2" /></label><label className="text-sm">Unidad<input required value={linea.unidad} onChange={(e) => update(linea.key, { unidad: e.target.value })} placeholder="kg, saco, litro…" className="mt-1 w-full rounded-lg border px-3 py-2" /></label><label className="text-sm">Precio por unidad<input required min="0.0001" step="0.0001" type="number" value={linea.precioUnitario} onChange={(e) => update(linea.key, { precioUnitario: e.target.value })} className="mt-1 w-full rounded-lg border px-3 py-2" /></label></div> : <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><label className="text-sm sm:col-span-2">Producto disponible<select required value={linea.fuenteId} onChange={(e) => seleccionarOrigen(linea, e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2"><option value="">Seleccionar producción/animal</option>{inventarios.produccion.map((x) => <option key={x.id} value={x.id}>{x.nombre} · {x.cantidadDisponible} {x.unidad}{x.lote ? ` · ${x.lote}` : ''}</option>)}</select></label><label className="text-sm">Cantidad<input required min={linea.fuente === 'ganado' ? 1 : 0.001} step={linea.fuente === 'ganado' ? 1 : 0.001} max={inventarios.produccion.find((x) => x.id === linea.fuenteId)?.cantidadDisponible} type="number" value={linea.cantidad} onChange={(e) => update(linea.key, { cantidad: e.target.value })} className="mt-1 w-full rounded-lg border px-3 py-2" /></label><label className="text-sm">Unidad<input readOnly value={linea.unidad} className="mt-1 w-full rounded-lg border bg-gray-50 px-3 py-2" /></label><label className="text-sm">Precio por unidad<input required min="0.0001" step="0.0001" type="number" value={linea.precioUnitario} onChange={(e) => update(linea.key, { precioUnitario: e.target.value })} className="mt-1 w-full rounded-lg border px-3 py-2" /></label></div>}
          <p className="text-right text-sm text-gray-600">Subtotal: <strong>{money(Number(linea.cantidad || 0) * Number(linea.precioUnitario || 0))}</strong></p>
        </section>)}
        <div className="flex flex-wrap items-center justify-between gap-3"><button type="button" onClick={() => setLineas([...lineas, nuevaLinea()])} className="text-sm font-semibold text-green-800">+ Agregar producto</button><div className="flex items-center gap-4"><strong>Total {money(total)}</strong><Button type="submit" loading={saving}>Guardar {tipo === 'compra' ? 'compra' : 'venta'}</Button></div></div>
      </form>
    </Card>
    <Card title="Movimientos recientes" subtitle="Compras, ventas y consumos de inventario registrados para esta finca."><div className="divide-y p-5">{loading ? <p>Cargando…</p> : movimientos.length ? movimientos.map((m) => <article key={m.id} className="flex flex-wrap justify-between gap-3 py-3"><div><span className={`mr-2 rounded-full px-2 py-1 text-xs ${m.tipo === 'compra' ? 'bg-blue-100 text-blue-800' : m.tipo === 'consumo' ? 'bg-amber-100 text-amber-800' : 'bg-green-100 text-green-800'}`}>{m.tipo === 'compra' ? 'Compra' : m.tipo === 'consumo' ? 'Consumo' : 'Venta'}</span><span className="text-sm text-gray-500">{m.fecha} · {m.contraparte || 'Sin contraparte'}</span><div className="mt-1 text-sm">{m.detalles?.map((d) => `${d.nombreSnapshot} (${d.cantidad} ${d.unidad})`).join(' · ')}</div></div><strong>{money(m.importeTotal)}</strong></article>) : <p className="text-sm text-gray-500">Aún no hay compras ni ventas.</p>}</div></Card>
  </div></DashboardLayout></ProtectedRoute>;
}
