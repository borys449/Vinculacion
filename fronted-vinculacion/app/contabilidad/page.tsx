'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import ProtectedRoute from '@/components/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import { useAuth } from '@/context/AuthContext';
import { fincaService, Lote } from '@/services/finca.service';
import { ganadoService, Ganado } from '@/services/ganado.service';
import {
  CategoriaFinanciera,
  CicloProductivo,
  contabilidadService,
  MovimientoInput,
  ProductoContable,
} from '@/services/contabilidad.service';

type Direccion = 'ingreso' | 'egreso';
type AsignacionDraft = { cicloId: string; importe: string; cantidad: string; ganadoId: string };
type LineaDraft = {
  key: string;
  productoId: string;
  categoriaId: string;
  descripcion: string;
  cantidad: string;
  unidad: string;
  precioUnitario: string;
  importe: string;
  asignaciones: AsignacionDraft[];
};

const nuevaLinea = (): LineaDraft => ({
  key: `${Date.now()}-${Math.random()}`,
  productoId: '', categoriaId: '', descripcion: '', cantidad: '', unidad: '',
  precioUnitario: '', importe: '', asignaciones: [],
});
const money = (value: unknown) => Number(value || 0).toLocaleString('es-EC', { style: 'currency', currency: 'USD' });
const num = (value: string) => Number(value || 0);

export default function ContabilidadPage() {
  const { user } = useAuth();
  const isAdmin = user?.tipo === 'administrador' || user?.area === 'administracion';
  const isGanaderia = user?.area === 'ganaderia';
  const tipoProductoUsuario = isAdmin ? 'agricola' : isGanaderia ? 'pecuario' : 'agricola';

  const [tab, setTab] = useState<'movimientos' | 'reportes'>('movimientos');
  const [direccion, setDireccion] = useState<Direccion>('egreso');
  const [fechaOperacion, setFechaOperacion] = useState(new Date().toISOString().slice(0, 10));
  const [descripcion, setDescripcion] = useState('');
  const [contraparte, setContraparte] = useState('');
  const [comprobante, setComprobante] = useState('');
  const [lineas, setLineas] = useState<LineaDraft[]>([nuevaLinea()]);
  const [productos, setProductos] = useState<ProductoContable[]>([]);
  const [categorias, setCategorias] = useState<CategoriaFinanciera[]>([]);
  const [ciclos, setCiclos] = useState<CicloProductivo[]>([]);
  const [lotes, setLotes] = useState<Lote[]>([]);
  const [animales, setAnimales] = useState<Ganado[]>([]);
  const [movimientos, setMovimientos] = useState<any[]>([]);
  const [reportes, setReportes] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [showCatalogos, setShowCatalogos] = useState(false);
  const [productoDraft, setProductoDraft] = useState({ nombre: '', tipo: tipoProductoUsuario, unidadBase: 'kg' });
  const [cicloDraft, setCicloDraft] = useState({ nombre: '', productoId: '', loteId: '', fechaInicio: new Date().toISOString().slice(0, 10), area: '', unidadArea: 'hectareas' });
  const [animalesCiclo, setAnimalesCiclo] = useState<string[]>([]);
  const [fechaDesde, setFechaDesde] = useState('');
  const [fechaHasta, setFechaHasta] = useState('');
  const [filtroProducto, setFiltroProducto] = useState('');
  const [filtroLote, setFiltroLote] = useState('');

  const cargarDatos = useCallback(async () => {
    setLoading(true);
    setErrorMessage('');
    try {
      const params: Record<string, string> = {};
      if (fechaDesde) params.fechaDesde = fechaDesde;
      if (fechaHasta) params.fechaHasta = fechaHasta;
      if (filtroProducto) params.productoId = filtroProducto;
      if (filtroLote) params.loteId = filtroLote;
      const results = await Promise.all([
        contabilidadService.getCatalogos(),
        contabilidadService.getMovimientos({ estado: 'todos' }),
        contabilidadService.getReportes(params),
        fincaService.getLotes(),
        isAdmin || isGanaderia ? ganadoService.getAll({ estado: 'activo' }) : Promise.resolve({ data: [] }),
      ]);
      setProductos(results[0].data.productos || []);
      setCategorias(results[0].data.categorias || []);
      setCiclos(results[0].data.ciclos || []);
      setMovimientos(results[1].data || []);
      setReportes(results[2].data || null);
      setLotes(results[3].data || []);
      setAnimales(results[4].data || []);
    } catch (e: any) {
      setErrorMessage(e.response?.data?.message || 'No se pudo cargar la información contable.');
    } finally {
      setLoading(false);
    }
  }, [fechaDesde, fechaHasta, filtroProducto, filtroLote, isAdmin, isGanaderia]);

  useEffect(() => { void cargarDatos(); }, [cargarDatos]);

  const lineTotal = (line: LineaDraft) => direccion === 'ingreso'
    ? Math.round(num(line.cantidad) * num(line.precioUnitario) * 100) / 100
    : Math.round(num(line.importe) * 100) / 100;
  const totalOperacion = lineas.reduce((sum, line) => sum + lineTotal(line), 0);
  const categoriasDireccion = categorias.filter((c) => c.direccion === direccion);

  const updateLinea = (key: string, changes: Partial<LineaDraft>) => {
    setLineas((current) => current.map((line) => line.key === key ? { ...line, ...changes } : line));
  };
  const agregarAsignacion = (line: LineaDraft) => {
    const asignado = line.asignaciones.reduce((sum, a) => sum + num(a.importe), 0);
    const remaining = Math.max(0, lineTotal(line) - asignado);
    const assignedQty = line.asignaciones.reduce((sum, a) => sum + num(a.cantidad), 0);
    const remainingQty = Math.max(0, num(line.cantidad) - assignedQty);
    updateLinea(line.key, { asignaciones: [...line.asignaciones, { cicloId: '', importe: remaining ? remaining.toFixed(2) : '', cantidad: direccion === 'ingreso' && remainingQty ? remainingQty.toFixed(3) : '', ganadoId: '' }] });
  };
  const updateAsignacion = (line: LineaDraft, index: number, changes: Partial<AsignacionDraft>) => {
    updateLinea(line.key, { asignaciones: line.asignaciones.map((a, i) => i === index ? { ...a, ...changes } : a) });
  };
  const quitarAsignacion = (line: LineaDraft, index: number) => {
    updateLinea(line.key, { asignaciones: line.asignaciones.filter((_, i) => i !== index) });
  };

  const crearProducto = async (event: FormEvent) => {
    event.preventDefault();
    try {
      await contabilidadService.createProducto(productoDraft);
      setProductoDraft({ nombre: '', tipo: tipoProductoUsuario, unidadBase: 'kg' });
      setSuccessMessage('Producto agregado al catálogo de esta finca.');
      await cargarDatos();
    } catch (e: any) { setErrorMessage(e.response?.data?.message || 'No se pudo guardar el producto.'); }
  };

  const crearCiclo = async (event: FormEvent) => {
    event.preventDefault();
    try {
      await contabilidadService.createCiclo({
        ...cicloDraft,
        productoId: Number(cicloDraft.productoId),
        loteId: cicloDraft.loteId ? Number(cicloDraft.loteId) : null,
        area: cicloDraft.area ? Number(cicloDraft.area) : null,
        ganadoIds: animalesCiclo.map(Number),
      });
      setCicloDraft({ nombre: '', productoId: '', loteId: '', fechaInicio: new Date().toISOString().slice(0, 10), area: '', unidadArea: 'hectareas' });
      setAnimalesCiclo([]);
      setSuccessMessage('Ciclo productivo creado.');
      await cargarDatos();
    } catch (e: any) { setErrorMessage(e.response?.data?.message || 'No se pudo crear el ciclo.'); }
  };

  const guardarMovimiento = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');
    if (lineas.some((line) => !(lineTotal(line) > 0))) {
      setErrorMessage('Completa cada línea con un importe mayor a cero.');
      return;
    }
    for (const line of lineas) {
      const assignedAmount = line.asignaciones.reduce((sum, a) => sum + num(a.importe), 0);
      const assignedQty = line.asignaciones.reduce((sum, a) => sum + num(a.cantidad), 0);
      if (assignedAmount - lineTotal(line) > 0.001 || (direccion === 'ingreso' && assignedQty - num(line.cantidad) > 0.001)) {
        setErrorMessage('La suma asignada supera el importe o la cantidad de alguna línea.');
        return;
      }
      if (line.asignaciones.some((a) => !a.cicloId || !(num(a.importe) > 0))) {
        setErrorMessage('Completa el ciclo y el importe de cada asignación o quita la fila incompleta.');
        return;
      }
    }
    const payload: MovimientoInput = {
      direccion, fechaOperacion, descripcion, contraparte, comprobante,
      detalles: lineas.map((line) => ({
        productoId: line.productoId ? Number(line.productoId) : undefined,
        categoriaId: line.categoriaId ? Number(line.categoriaId) : undefined,
        descripcion: line.descripcion,
        ...(direccion === 'ingreso' ? {
          cantidad: num(line.cantidad), unidad: line.unidad || productos.find((p) => p.id === Number(line.productoId))?.unidadBase || 'unidades',
          precioUnitario: num(line.precioUnitario),
        } : { cantidad: line.cantidad ? num(line.cantidad) : undefined, unidad: line.unidad || undefined, importeLinea: lineTotal(line) }),
        asignaciones: line.asignaciones.map((a) => ({
          cicloId: Number(a.cicloId), importeAsignado: num(a.importe),
          ...(direccion === 'ingreso' ? { cantidadAsignada: num(a.cantidad) } : {}),
          ganadoId: a.ganadoId ? Number(a.ganadoId) : null,
        })),
      })),
    };
    setSaving(true);
    try {
      await contabilidadService.createMovimiento(payload);
      setLineas([nuevaLinea()]);
      setDescripcion(''); setContraparte(''); setComprobante('');
      setFechaOperacion(new Date().toISOString().slice(0, 10));
      setSuccessMessage('Operación guardada. Los importes pendientes de asignar aparecen en el listado.');
      await cargarDatos();
    } catch (e: any) { setErrorMessage(e.response?.data?.message || 'No se pudo guardar la operación.'); }
    finally { setSaving(false); }
  };

  const crearPayloadDeAnulacion = async (id: number) => {
    const motivo = window.prompt('Motivo para anular esta operación (mínimo 5 caracteres):');
    if (!motivo) return;
    try { await contabilidadService.anularMovimiento(id, motivo); setSuccessMessage('Movimiento anulado.'); await cargarDatos(); }
    catch (e: any) { setErrorMessage(e.response?.data?.message || 'No se pudo anular.'); }
  };

  const report = reportes?.resumen || { ingresos: 0, egresos: 0, costosDirectos: 0, costosIndirectos: 0, ingresosSinAsignar: 0, egresosSinAsignar: 0, balance: 0 };
  const ciclosFiltrados = reportes?.porCiclo || [];
  const productosFiltrados = reportes?.porProducto || [];
  const lotesFiltrados = reportes?.porLote || [];

  const categoriasForLine = (line: LineaDraft) => categorias.filter((c) => c.direccion === direccion);
  return (
    <ProtectedRoute>
      <DashboardLayout>
        <main className="p-4 md:p-8 space-y-6">
          <header className="flex flex-col md:flex-row md:items-end md:justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-green-700">Gestión financiera agropecuaria</p>
              <h1 className="text-3xl font-bold text-gray-900">Contabilidad</h1>
              <p className="mt-1 text-sm text-gray-500">Movimientos por producto, ciclo y lote.</p>
            </div>
            <div className="flex gap-2">
              <button onClick={() => setTab('movimientos')} className={`rounded-lg px-4 py-2 text-sm font-semibold ${tab === 'movimientos' ? 'bg-green-700 text-white' : 'bg-white text-gray-700 border'}`}>Movimientos</button>
              <button onClick={() => setTab('reportes')} className={`rounded-lg px-4 py-2 text-sm font-semibold ${tab === 'reportes' ? 'bg-green-700 text-white' : 'bg-white text-gray-700 border'}`}>Reportes</button>
            </div>
          </header>

          {errorMessage && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{errorMessage}<button className="ml-3 font-bold" onClick={() => setErrorMessage('')}>Cerrar</button></div>}
          {successMessage && <div role="status" className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">{successMessage}<button className="ml-3 font-bold" onClick={() => setSuccessMessage('')}>Cerrar</button></div>}

          {tab === 'movimientos' ? (
            <div className="space-y-6">
              <Card title="Nueva operación" subtitle="Una cabecera puede contener varias líneas; asigna cada línea al ciclo que corresponda.">
                <form onSubmit={guardarMovimiento} className="space-y-5 p-5">
                  <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                    <label className="text-sm font-medium text-gray-700">Tipo
                      <select value={direccion} onChange={(e) => { setDireccion(e.target.value as Direccion); setLineas([nuevaLinea()]); }} className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2">
                        <option value="egreso">Egreso</option><option value="ingreso">Ingreso / venta</option>
                      </select>
                    </label>
                    <label className="text-sm font-medium text-gray-700">Fecha de operación
                      <input type="date" required value={fechaOperacion} onChange={(e) => setFechaOperacion(e.target.value)} className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2" />
                    </label>
                    <label className="text-sm font-medium text-gray-700">Proveedor / cliente
                      <input value={contraparte} onChange={(e) => setContraparte(e.target.value)} className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2" placeholder="Opcional" />
                    </label>
                    <label className="text-sm font-medium text-gray-700">N.º de comprobante
                      <input value={comprobante} onChange={(e) => setComprobante(e.target.value)} className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2" placeholder="Opcional" />
                    </label>
                  </div>
                  <label className="block text-sm font-medium text-gray-700">Descripción general
                    <input value={descripcion} onChange={(e) => setDescripcion(e.target.value)} className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2" placeholder="Ej.: compra de insumos para la campaña" />
                  </label>

                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h2 className="font-semibold text-gray-900">Detalle de la operación</h2>
                      <button type="button" onClick={() => setLineas([...lineas, nuevaLinea()])} className="rounded-lg border border-green-700 px-3 py-2 text-sm font-semibold text-green-800">+ Agregar línea</button>
                    </div>
                    {lineas.map((line, index) => {
                      const availableProducts = productos.filter((p) => isAdmin || p.tipo === tipoProductoUsuario);
                      const productForLine = availableProducts.find((p) => p.id === Number(line.productoId));
                      const lineCycles = ciclos.filter((c) => !line.productoId || c.productoId === Number(line.productoId));
                      const assignedAmount = line.asignaciones.reduce((sum, a) => sum + num(a.importe), 0);
                      const remainingAmount = Math.max(0, lineTotal(line) - assignedAmount);
                      return (
                        <section key={line.key} className="rounded-xl border border-gray-200 bg-gray-50 p-4 space-y-4">
                          <div className="flex items-center justify-between"><h3 className="font-semibold text-gray-800">Línea {index + 1}</h3>{lineas.length > 1 && <button type="button" onClick={() => setLineas(lineas.filter((l) => l.key !== line.key))} className="text-sm text-red-600">Quitar línea</button>}</div>
                          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
                            {direccion === 'ingreso' ? <>
                              <label className="text-xs font-semibold text-gray-600">Producto
                                <select required value={line.productoId} onChange={(e) => { const p = availableProducts.find((item) => item.id === Number(e.target.value)); updateLinea(line.key, { productoId: e.target.value, unidad: p?.unidadBase || '', asignaciones: [] }); }} className="mt-1 w-full rounded-lg border bg-white px-3 py-2 text-sm"><option value="">Seleccionar</option>{availableProducts.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select>
                              </label>
                              <label className="text-xs font-semibold text-gray-600">Cantidad
                                <input required min="0.001" step="0.001" type="number" value={line.cantidad} onChange={(e) => updateLinea(line.key, { cantidad: e.target.value })} className="mt-1 w-full rounded-lg border bg-white px-3 py-2 text-sm" />
                              </label>
                              <label className="text-xs font-semibold text-gray-600">Unidad
                                <input required value={line.unidad || productForLine?.unidadBase || ''} onChange={(e) => updateLinea(line.key, { unidad: e.target.value })} className="mt-1 w-full rounded-lg border bg-white px-3 py-2 text-sm" placeholder="kg, litros, unidades" />
                              </label>
                              <label className="text-xs font-semibold text-gray-600">Precio unitario
                                <input required min="0.0001" step="0.0001" type="number" value={line.precioUnitario} onChange={(e) => updateLinea(line.key, { precioUnitario: e.target.value })} className="mt-1 w-full rounded-lg border bg-white px-3 py-2 text-sm" />
                              </label>
                            </> : <>
                              <label className="text-xs font-semibold text-gray-600">Categoría de egreso
                                <select required value={line.categoriaId} onChange={(e) => updateLinea(line.key, { categoriaId: e.target.value })} className="mt-1 w-full rounded-lg border bg-white px-3 py-2 text-sm"><option value="">Seleccionar</option>{categoriasForLine(line).map((c) => <option key={c.id} value={c.id}>{c.nombre} · {c.tipoCosto}</option>)}</select>
                              </label>
                              <label className="text-xs font-semibold text-gray-600">Cantidad (opcional)
                                <input min="0.001" step="0.001" type="number" value={line.cantidad} onChange={(e) => updateLinea(line.key, { cantidad: e.target.value })} className="mt-1 w-full rounded-lg border bg-white px-3 py-2 text-sm" />
                              </label>
                              <label className="text-xs font-semibold text-gray-600">Unidad (opcional)
                                <input value={line.unidad} onChange={(e) => updateLinea(line.key, { unidad: e.target.value })} className="mt-1 w-full rounded-lg border bg-white px-3 py-2 text-sm" placeholder="kg, litros, unidades" />
                              </label>
                              <label className="text-xs font-semibold text-gray-600">Importe
                                <input required min="0.01" step="0.01" type="number" value={line.importe} onChange={(e) => updateLinea(line.key, { importe: e.target.value })} className="mt-1 w-full rounded-lg border bg-white px-3 py-2 text-sm" />
                              </label>
                            </>}
                          </div>
                          <label className="block text-xs font-semibold text-gray-600">Concepto de la línea
                            <input required value={line.descripcion} onChange={(e) => updateLinea(line.key, { descripcion: e.target.value })} className="mt-1 w-full rounded-lg border bg-white px-3 py-2 text-sm" placeholder={direccion === 'ingreso' ? `Venta de ${productForLine?.nombre || 'producto'}` : 'Ej.: fertilizante para el ciclo'} />
                          </label>
                          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-200 pt-3">
                            <div><span className="text-sm text-gray-600">Subtotal: </span><strong className="text-gray-900">{money(lineTotal(line))}</strong></div>
                            <div className="text-xs text-gray-600">Asignado {money(assignedAmount)} · Pendiente {money(remainingAmount)}</div>
                          </div>
                          <div className="space-y-2">
                            <div className="flex items-center justify-between"><p className="text-sm font-semibold text-gray-800">{direccion === 'ingreso' ? 'Origen de la venta' : line.categoriaId && categorias.find((c) => c.id === Number(line.categoriaId))?.tipoCosto === 'indirecto' ? 'Distribuir costo indirecto' : 'Asignar costo al ciclo'}</p><button type="button" onClick={() => agregarAsignacion(line)} disabled={!ciclos.length} className="text-sm font-semibold text-green-800 disabled:text-gray-400">+ Asignar ciclo</button></div>
                            {line.asignaciones.map((a, aIndex) => <div key={`${line.key}-a-${aIndex}`} className="grid gap-2 rounded-lg bg-white p-3 md:grid-cols-4">
                              <select required value={a.cicloId} onChange={(e) => updateAsignacion(line, aIndex, { cicloId: e.target.value })} className="rounded-lg border px-2 py-2 text-sm"><option value="">Ciclo productivo</option>{lineCycles.map((c) => <option key={c.id} value={c.id}>{c.producto.nombre} · {c.nombre}{c.lote?.nombre ? ` · ${c.lote.nombre}` : ''}</option>)}</select>
                              <input required min="0.01" step="0.01" type="number" aria-label="Importe asignado" placeholder="Importe USD" value={a.importe} onChange={(e) => updateAsignacion(line, aIndex, { importe: e.target.value })} className="rounded-lg border px-2 py-2 text-sm" />
                              {direccion === 'ingreso' ? <input required min="0.001" step="0.001" type="number" aria-label="Cantidad asignada" placeholder={`Cantidad ${line.unidad || ''}`} value={a.cantidad} onChange={(e) => updateAsignacion(line, aIndex, { cantidad: e.target.value })} className="rounded-lg border px-2 py-2 text-sm" /> : <select value={a.ganadoId} onChange={(e) => updateAsignacion(line, aIndex, { ganadoId: e.target.value })} className="rounded-lg border px-2 py-2 text-sm"><option value="">Grupo / ciclo completo</option>{animales.map((animal) => <option key={animal.id} value={animal.id}>{animal.identificacion}</option>)}</select>}
                              <button type="button" onClick={() => quitarAsignacion(line, aIndex)} className="text-sm text-red-600">Quitar asignación</button>
                            </div>)}
                            {!ciclos.length && <p className="text-xs text-amber-700">Primero crea un producto y un ciclo en “Administrar productos y ciclos”.</p>}
                          </div>
                        </section>
                      );
                    })}
                  </div>
                  <div className="flex flex-col items-end gap-3 border-t pt-4">
                    <p className="text-lg font-bold text-gray-900">Total de la operación: {money(totalOperacion)}</p>
                    <Button type="submit" loading={saving}>Guardar {direccion === 'ingreso' ? 'ingreso' : 'egreso'}</Button>
                  </div>
                </form>
              </Card>

              <Card title="Administrar productos y ciclos" subtitle="Los productos pertenecen a esta finca. Un ciclo identifica producto, periodo y lote o grupo animal.">
                <div className="p-5">
                  <button type="button" className="text-sm font-semibold text-green-800" onClick={() => setShowCatalogos((v) => !v)}>{showCatalogos ? 'Ocultar herramientas' : 'Mostrar herramientas de catálogo'}</button>
                  {showCatalogos && <div className="mt-4 grid gap-6 lg:grid-cols-2">
                    <form onSubmit={crearProducto} className="space-y-3 rounded-xl border p-4">
                      <h3 className="font-semibold">Nuevo producto</h3>
                      <input required value={productoDraft.nombre} onChange={(e) => setProductoDraft({ ...productoDraft, nombre: e.target.value })} placeholder="Nombre: cacao, leche…" className="w-full rounded-lg border px-3 py-2 text-sm" />
                      {isAdmin && <select value={productoDraft.tipo} onChange={(e) => setProductoDraft({ ...productoDraft, tipo: e.target.value })} className="w-full rounded-lg border px-3 py-2 text-sm"><option value="agricola">Agrícola</option><option value="pecuario">Pecuario</option></select>}
                      <div className="flex gap-2"><select value={productoDraft.unidadBase} onChange={(e) => setProductoDraft({ ...productoDraft, unidadBase: e.target.value })} className="rounded-lg border px-3 py-2 text-sm"><option value="kg">kg</option><option value="litros">litros</option><option value="unidades">unidades</option><option value="toneladas">toneladas</option><option value="cajas">cajas</option></select><Button type="submit" size="sm">Crear producto</Button></div>
                    </form>
                    <form onSubmit={crearCiclo} className="space-y-3 rounded-xl border p-4">
                      <h3 className="font-semibold">Nuevo ciclo productivo</h3>
                      <input required value={cicloDraft.nombre} onChange={(e) => setCicloDraft({ ...cicloDraft, nombre: e.target.value })} placeholder="Nombre: Cacao 2026, Lote de postura…" className="w-full rounded-lg border px-3 py-2 text-sm" />
                      <select required value={cicloDraft.productoId} onChange={(e) => setCicloDraft({ ...cicloDraft, productoId: e.target.value, loteId: '' })} className="w-full rounded-lg border px-3 py-2 text-sm"><option value="">Producto</option>{productos.filter((p) => isAdmin || p.tipo === tipoProductoUsuario).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select>
                      <select value={cicloDraft.loteId} onChange={(e) => setCicloDraft({ ...cicloDraft, loteId: e.target.value })} className="w-full rounded-lg border px-3 py-2 text-sm"><option value="">Sin lote asignado</option>{lotes.filter((l) => !cicloDraft.productoId || l.tipo === (productos.find((p) => p.id === Number(cicloDraft.productoId))?.tipo === 'pecuario' ? 'ganaderia' : 'agricultura')).map((l) => <option key={l.id} value={l.id}>{l.nombre}</option>)}</select>
                      <div className="grid grid-cols-2 gap-2"><input required type="date" value={cicloDraft.fechaInicio} onChange={(e) => setCicloDraft({ ...cicloDraft, fechaInicio: e.target.value })} className="rounded-lg border px-3 py-2 text-sm" /><input type="number" min="0.001" step="0.001" value={cicloDraft.area} onChange={(e) => setCicloDraft({ ...cicloDraft, area: e.target.value })} placeholder="Área (opcional)" className="rounded-lg border px-3 py-2 text-sm" /></div>
                      {productos.find((p) => p.id === Number(cicloDraft.productoId))?.tipo === 'pecuario' && animales.length > 0 && <label className="block text-xs text-gray-600">Animales del grupo (opcional)<select multiple value={animalesCiclo} onChange={(e) => setAnimalesCiclo(Array.from(e.target.selectedOptions).map((o) => o.value))} className="mt-1 h-24 w-full rounded-lg border px-2 py-1 text-sm">{animales.map((animal) => <option key={animal.id} value={animal.id}>{animal.identificacion}</option>)}</select></label>}
                      <Button type="submit" size="sm">Crear ciclo</Button>
                    </form>
                  </div>}
                </div>
              </Card>

              <Card title="Movimientos recientes" subtitle="Ingresos y egresos guardados para esta finca.">
                <div className="space-y-3 p-5">
                  {loading ? <p className="text-sm text-gray-500">Cargando…</p> : movimientos.length === 0 ? <p className="text-sm text-gray-500">Aún no hay operaciones contables.</p> : movimientos.map((m) => {
                    const pending = (m.detalles || []).some((d: any) => (d.asignaciones || []).reduce((s: number, a: any) => s + Number(a.importeAsignado || 0), 0) + 0.001 < Number(d.importeLinea));
                    return <article key={m.id} className="rounded-xl border p-4">
                      <div className="flex flex-wrap items-start justify-between gap-3"><div><span className={`rounded-full px-2 py-1 text-xs font-semibold ${m.direccion === 'ingreso' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>{m.direccion === 'ingreso' ? 'Ingreso' : 'Egreso'}</span><span className="ml-2 text-sm text-gray-500">{m.fechaOperacion}</span><h3 className="mt-2 font-semibold text-gray-900">{m.descripcion || m.contraparte || 'Operación sin descripción'}</h3><p className="text-xs text-gray-500">{m.detalles?.length || 0} líneas · {m.comprobante || 'Sin comprobante'} · {m.estado}</p></div><div className="text-right"><strong className="text-lg">{money(m.importeTotal)}</strong>{pending && <p className="text-xs font-semibold text-amber-700">Asignación pendiente</p>}</div></div>
                      <div className="mt-3 divide-y">{m.detalles?.map((d: any) => <div key={d.id} className="flex flex-col justify-between gap-1 py-2 text-sm md:flex-row"><span>{d.producto?.nombre || d.categoria?.nombre || d.descripcion} <span className="text-gray-500">{d.cantidad ? `· ${d.cantidad} ${d.unidad || ''}` : ''}</span></span><span>{money(d.importeLinea)}{d.asignaciones?.length ? <span className="ml-2 text-xs text-gray-500">→ {d.asignaciones.map((a: any) => `${a.ciclo?.nombre || 'Ciclo'}${a.ciclo?.lote?.nombre ? ` / ${a.ciclo.lote.nombre}` : ''}`).join(', ')}</span> : null}</span></div>)}</div>
                      {m.estado === 'registrado' && <button onClick={() => void crearPayloadDeAnulacion(m.id)} className="mt-2 text-xs font-semibold text-red-700">Anular operación</button>}
                    </article>;
                  })}
                </div>
              </Card>
            </div>
          ) : (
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
                <Card title="Resultado por producto"><div className="divide-y p-5">{productosFiltrados.length ? productosFiltrados.map((p: any) => <div key={p.id} className="flex justify-between gap-3 py-3 text-sm"><div><strong>{p.nombre}</strong><p className="text-xs text-gray-500">Costos directos {money(p.costosDirectos)} · indirectos {money(p.costosIndirectos)}</p></div><div className="text-right"><p>Ingresos {money(p.ingresos)}</p><strong>Margen asignado {money(Number(p.ingresos) - Number(p.costosDirectos) - Number(p.costosIndirectos))}</strong></div></div>) : <p className="text-sm text-gray-500">No hay datos para los filtros elegidos.</p>}</div></Card>
                <Card title="Resultado por lote"><div className="divide-y p-5">{lotesFiltrados.length ? lotesFiltrados.map((l: any) => <div key={l.id} className="flex justify-between gap-3 py-3 text-sm"><div><strong>{l.nombre}</strong><p className="text-xs text-gray-500">Directos {money(l.costosDirectos)} · indirectos {money(l.costosIndirectos)}</p></div><div className="text-right"><p>Ingresos {money(l.ingresos)}</p><strong>Margen asignado {money(Number(l.ingresos) - Number(l.costosDirectos) - Number(l.costosIndirectos))}</strong></div></div>) : <p className="text-sm text-gray-500">No hay datos por lote para los filtros elegidos.</p>}</div></Card>
              </div>
              <Card title="Ciclos productivos"><div className="divide-y p-5">{ciclosFiltrados.length ? ciclosFiltrados.map((c: any) => <div key={c.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm"><div><strong>{c.nombre}</strong><p className="text-xs text-gray-500">{c.producto} · {c.lote}</p></div><div className="text-right">Ingresos {money(c.ingresos)} · Costos {money(Number(c.costosDirectos) + Number(c.costosIndirectos))}<p className="font-semibold">Margen {money(Number(c.ingresos) - Number(c.costosDirectos) - Number(c.costosIndirectos))}</p></div></div>) : <p className="text-sm text-gray-500">No hay ciclos con operaciones para los filtros elegidos.</p>}</div></Card>
            </div>
          )}
        </main>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
