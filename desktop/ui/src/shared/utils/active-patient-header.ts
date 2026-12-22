export interface ActiveHeaderPatient {
  name: string;
  id?: string;
  fileNumber?: string;
  phone?: string;
}

const EVENT_NAME = 'clinic:active-patient-changed';

export function setActiveHeaderPatient(patient: ActiveHeaderPatient | null) {
  if (typeof window === 'undefined') return;
  (window as any).__clinicActiveHeaderPatient = patient;
  window.dispatchEvent(new CustomEvent<ActiveHeaderPatient | null>(EVENT_NAME, { detail: patient }));
}

export function getActiveHeaderPatient(): ActiveHeaderPatient | null {
  if (typeof window === 'undefined') return null;
  return (window as any).__clinicActiveHeaderPatient || null;
}

export function subscribeActiveHeaderPatient(
  callback: (patient: ActiveHeaderPatient | null) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (e: Event) => {
    callback((e as CustomEvent<ActiveHeaderPatient | null>).detail ?? null);
  };
  window.addEventListener(EVENT_NAME, handler);
  return () => window.removeEventListener(EVENT_NAME, handler);
}
