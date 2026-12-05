export async function apiFetch<T>(url: string, options?: RequestInit): Promise<T> {
  const isFormData = options?.body instanceof FormData;
  const res = await fetch(url, {
    credentials: 'include',
    ...options,
    headers: isFormData
      ? options?.headers
      : {
          'Content-Type': 'application/json',
          ...options?.headers,
        },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Error ${res.status} al comunicarse con el servidor.`);
  }
  return data as T;
}

export function formatCurrency(amount: number, symbol = '$'): string {
  return `${symbol} ${Math.round(amount).toLocaleString('es-AR')}`;
}

export const ORDER_STATUS_LABELS: Record<string, { label: string; color: string }> = {
  borrador: { label: 'Guardado (sin confirmar)', color: 'bg-slate-100 text-slate-700 border-slate-300' },
  pendiente: { label: 'Pendiente', color: 'bg-amber-100 text-amber-800 border-amber-200' },
  confirmado: { label: 'Confirmado', color: 'bg-blue-100 text-blue-800 border-blue-200' },
  en_preparacion: { label: 'En preparación', color: 'bg-indigo-100 text-indigo-800 border-indigo-200' },
  enviado: { label: 'Enviado', color: 'bg-cyan-100 text-cyan-800 border-cyan-200' },
  entregado: { label: 'Entregado', color: 'bg-lime-100 text-lime-800 border-lime-300' },
  cancelado: { label: 'Cancelado', color: 'bg-rose-100 text-rose-800 border-rose-200' },
};
