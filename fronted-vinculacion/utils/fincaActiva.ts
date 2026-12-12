const FINCA_ACTIVA_KEY = 'finca_activa_id';

export function getFincaActivaId(): number | null {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem(FINCA_ACTIVA_KEY);
  if (!raw) return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function setFincaActivaId(id: number): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(FINCA_ACTIVA_KEY, String(id));
}

export function clearFincaActivaId(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(FINCA_ACTIVA_KEY);
}