const FINCA_ACTIVA_KEY = 'finca_activa_id';
const FINCA_ACTIVA_NOMBRE_KEY = 'finca_activa_nombre';

export function getFincaActivaId(): number | null {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem(FINCA_ACTIVA_KEY);
  if (!raw) return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function setFincaActivaId(id: number, nombre?: string): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(FINCA_ACTIVA_KEY, String(id));
  if (typeof nombre === 'string') {
    if (nombre.trim()) {
      localStorage.setItem(FINCA_ACTIVA_NOMBRE_KEY, nombre.trim());
    } else {
      localStorage.removeItem(FINCA_ACTIVA_NOMBRE_KEY);
    }
  }
}

export function getFincaActivaNombre(): string {
  if (typeof window === 'undefined') return '';
  return localStorage.getItem(FINCA_ACTIVA_NOMBRE_KEY) || '';
}

export function setFincaActivaNombre(nombre: string): void {
  if (typeof window === 'undefined') return;
  if (nombre && nombre.trim()) {
    localStorage.setItem(FINCA_ACTIVA_NOMBRE_KEY, nombre.trim());
  } else {
    localStorage.removeItem(FINCA_ACTIVA_NOMBRE_KEY);
  }
}

export function clearFincaActivaId(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(FINCA_ACTIVA_KEY);
  localStorage.removeItem(FINCA_ACTIVA_NOMBRE_KEY);
}