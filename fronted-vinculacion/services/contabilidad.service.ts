import api from '@/lib/axios';

export interface ProductoContable {
  id: number;
  nombre: string;
  tipo: 'agricola' | 'pecuario';
  unidadBase: string;
  activo: boolean;
}

export interface CategoriaFinanciera {
  id: number;
  nombre: string;
  direccion: 'ingreso' | 'egreso';
  tipoCosto: 'directo' | 'indirecto' | null;
}

export interface CicloProductivo {
  id: number;
  nombre: string;
  productoId: number;
  producto: ProductoContable;
  lote?: { id: number; nombre: string } | null;
  fechaInicio: string;
  estado: string;
}

export interface AsignacionInput {
  cicloId: number;
  importeAsignado: number;
  cantidadAsignada?: number;
  ganadoId?: number | null;
}

export interface DetalleMovimientoInput {
  productoId?: number;
  categoriaId?: number;
  descripcion: string;
  cantidad?: number;
  unidad?: string;
  precioUnitario?: number;
  importeLinea?: number;
  asignaciones: AsignacionInput[];
}

export interface MovimientoInput {
  direccion: 'ingreso' | 'egreso';
  fechaOperacion: string;
  descripcion?: string;
  contraparte?: string;
  comprobante?: string;
  detalles: DetalleMovimientoInput[];
}

const prefix = '/contabilidad';

export const contabilidadService = {
  getCatalogos: async () => (await api.get(`${prefix}/catalogos`)).data,
  createProducto: async (data: { nombre: string; tipo: string; unidadBase: string }) =>
    (await api.post(`${prefix}/productos`, data)).data,
  createCiclo: async (data: Record<string, unknown>) =>
    (await api.post(`${prefix}/ciclos`, data)).data,
  createCategoria: async (data: Record<string, unknown>) =>
    (await api.post(`${prefix}/categorias`, data)).data,
  getMovimientos: async (params?: Record<string, string>) =>
    (await api.get(`${prefix}/movimientos`, { params })).data,
  createMovimiento: async (data: MovimientoInput) =>
    (await api.post(`${prefix}/movimientos`, data)).data,
  updateAsignaciones: async (id: number, detalles: Array<{ detalleId: number; asignaciones: AsignacionInput[] }>) =>
    (await api.put(`${prefix}/movimientos/${id}/asignaciones`, { detalles })).data,
  anularMovimiento: async (id: number, motivo: string) =>
    (await api.post(`${prefix}/movimientos/${id}/anular`, { motivo })).data,
  getReportes: async (params?: Record<string, string>) =>
    (await api.get(`${prefix}/reportes`, { params })).data,
};
