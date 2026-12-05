import React, { useEffect, useState } from 'react';
import { Search, Trophy, Save, Percent, X } from 'lucide-react';
import { apiFetch, formatCurrency, ORDER_STATUS_LABELS } from '@/lib/api';
import { useStore } from '@/context/StoreContext';
import type { Order } from '@/types/store';

export function AdminOrdersTab() {
  const { notify } = useStore();
  const [orders, setOrders] = useState<Order[]>([]);
  const [filterStatus, setFilterStatus] = useState('');
  const [loading, setLoading] = useState(true);

  const loadOrders = async (st = filterStatus) => {
    setLoading(true);
    try {
      const qs = st ? `?status=${encodeURIComponent(st)}` : '';
      const res = await apiFetch<{ orders: Order[] }>(`/api/admin/orders${qs}`);
      setOrders(res.orders);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders();
  }, [filterStatus]);

  const handleStatusChange = async (orderId: number, status: string) => {
    await apiFetch(`/api/admin/orders/${orderId}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    });
    notify('success', 'Estado del pedido actualizado.');
    await loadOrders();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display font-bold text-xl text-[#0B1528]">Gestión de Pedidos</h2>
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-xs font-bold"
        >
          <option value="">Todos los estados</option>
          {Object.entries(ORDER_STATUS_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="h-40 rounded-2xl bg-slate-100 animate-pulse" />
      ) : orders.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          No hay pedidos registrados con ese filtro.
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((o) => {
            const st = ORDER_STATUS_LABELS[o.status] ?? {
              label: o.status,
              color: 'bg-slate-100 text-slate-800',
            };
            return (
              <div key={o.id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-display font-bold text-base text-[#0B1528]">
                        #{o.orderNumber}
                      </span>
                      <span className={`px-2.5 py-0.5 rounded-full border text-xs font-bold ${st.color}`}>
                        {st.label}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Cliente: <strong>{o.customerName}</strong> ({o.customerEmail} · {o.customerPhone})
                      {o.clubName && ` · Club: ${o.clubName}`}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <select
                      value={o.status}
                      onChange={(e) => handleStatusChange(o.id, e.target.value)}
                      className="border border-slate-300 rounded-xl px-3 py-1.5 text-xs font-bold bg-[#F4F6F9]"
                    >
                      {Object.entries(ORDER_STATUS_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                    <span className="font-display font-bold text-lg text-[#0B1528]">
                      {formatCurrency(o.total)}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="space-y-1">
                    <p className="font-bold uppercase text-slate-400">Productos</p>
                    {o.items.map((i) => (
                      <div key={i.id} className="flex justify-between">
                        <span>
                          {i.quantity}× {i.productName}{' '}
                          {i.variantLabel ? `(${i.variantLabel})` : ''}
                          {(i.looseQuantity ?? 0) > 0 ? ` + ${i.looseQuantity} unid. suelta(s)` : ''}
                        </span>
                        <span className="font-bold">{formatCurrency(i.lineTotal)}</span>
                      </div>
                    ))}
                  </div>
                  <div className="bg-[#F4F6F9] rounded-xl p-3">
                    <p className="font-bold uppercase text-slate-400 mb-1">Entrega</p>
                    <p>
                      {o.shippingAddress.street} {o.shippingAddress.streetNumber}{' '}
                      {o.shippingAddress.floorApt}
                    </p>
                    <p>
                      {o.shippingAddress.city}, {o.shippingAddress.province} (CP{' '}
                      {o.shippingAddress.postalCode})
                    </p>
                    {o.notes && <p className="mt-1 italic text-slate-500">Nota: {o.notes}</p>}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface AdminCustomerRow {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  province: string;
  city: string;
  clubName: string;
  priceAdjustmentPercent: number;
  pricingLabel: string;
  ordersCount: number;
  totalSpent: number;
  createdAt: string;
}

export function AdminCustomersTab() {
  const { notify } = useStore();
  const [customers, setCustomers] = useState<AdminCustomerRow[]>([]);
  const [q, setQ] = useState('');
  const [editingCustomer, setEditingCustomer] = useState<AdminCustomerRow | null>(null);
  const [adjMode, setAdjMode] = useState<'none' | 'discount' | 'markup'>('none');
  const [adjPercent, setAdjPercent] = useState<number>(0);
  const [adjLabel, setAdjLabel] = useState('');
  const [savingPricing, setSavingPricing] = useState(false);

  const loadCustomers = async (query = q) => {
    const res = await apiFetch<{ customers: AdminCustomerRow[] }>(
      `/api/admin/customers?q=${encodeURIComponent(query)}`
    );
    setCustomers(res.customers);
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      loadCustomers(q);
    }, 200);
    return () => clearTimeout(timer);
  }, [q]);

  const openPricingModal = (c: AdminCustomerRow) => {
    setEditingCustomer(c);
    if (c.priceAdjustmentPercent < 0) {
      setAdjMode('discount');
      setAdjPercent(Math.abs(c.priceAdjustmentPercent));
    } else if (c.priceAdjustmentPercent > 0) {
      setAdjMode('markup');
      setAdjPercent(c.priceAdjustmentPercent);
    } else {
      setAdjMode('none');
      setAdjPercent(0);
    }
    setAdjLabel(c.pricingLabel || '');
  };

  const handleSavePricing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCustomer) return;
    const signedPercent =
      adjMode === 'none' ? 0 : adjMode === 'discount' ? -Math.abs(adjPercent) : Math.abs(adjPercent);

    setSavingPricing(true);
    try {
      await apiFetch(`/api/admin/customers/${editingCustomer.id}/pricing`, {
        method: 'PUT',
        body: JSON.stringify({
          priceAdjustmentPercent: signedPercent,
          pricingLabel: adjMode === 'none' ? '' : adjLabel.trim(),
        }),
      });
      notify('success', `Tarifa actualizada para ${editingCustomer.firstName} ${editingCustomer.lastName}.`);
      setEditingCustomer(null);
      await loadCustomers(q);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Error al actualizar tarifa.');
    } finally {
      setSavingPricing(false);
    }
  };

  const previewFactor =
    adjMode === 'none'
      ? 1
      : adjMode === 'discount'
      ? 1 - Math.abs(adjPercent || 0) / 100
      : 1 + Math.abs(adjPercent || 0) / 100;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-bold text-xl text-[#0B1528]">Clientes y Clubes</h2>
          <p className="text-xs text-slate-500">
            Asigná descuentos o aumentos porcentuales personalizados sobre todo el catálogo para clientes específicos.
          </p>
        </div>
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar por nombre, correo o club..."
            className="w-full bg-white border border-slate-200 rounded-xl pl-10 pr-4 py-2 text-sm"
          />
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F4F6F9] border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="py-3 px-4">Cliente</th>
                <th className="py-3 px-4">Contacto</th>
                <th className="py-3 px-4">Ubicación</th>
                <th className="py-3 px-4">Club</th>
                <th className="py-3 px-4">Tarifa Asignada</th>
                <th className="py-3 px-4">Pedidos</th>
                <th className="py-3 px-4 text-right">Total Comprado</th>
                <th className="py-3 px-4 text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {customers.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    No se encontraron clientes registrados.
                  </td>
                </tr>
              ) : (
                customers.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-bold text-[#0B1528]">
                      {c.firstName} {c.lastName}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <div>{c.email}</div>
                      <div className="text-slate-500">{c.phone}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {c.city}, {c.province}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      {c.clubName ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-50 text-[#1D63FF] font-bold">
                          <Trophy className="w-3 h-3" />
                          {c.clubName}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      {c.priceAdjustmentPercent === 0 ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 font-semibold">
                          General (0%)
                        </span>
                      ) : c.priceAdjustmentPercent < 0 ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-lime-200 text-slate-950 font-bold">
                          {c.priceAdjustmentPercent}% Descuento
                          {c.pricingLabel ? ` · ${c.pricingLabel}` : ''}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 font-bold">
                          +{c.priceAdjustmentPercent}% Aumento
                          {c.pricingLabel ? ` · ${c.pricingLabel}` : ''}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-semibold">{c.ordersCount}</td>
                    <td className="py-3 px-4 text-right font-bold text-[#0B1528]">
                      {formatCurrency(c.totalSpent)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => openPricingModal(c)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#0B1528] hover:bg-[#1D63FF] text-lime-400 hover:text-white text-xs font-bold transition cursor-pointer"
                      >
                        <Percent className="w-3.5 h-3.5" />
                        Tarifa
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Customer Pricing Modal */}
      {editingCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 bg-[#0B1528] text-white flex items-center justify-between">
              <h3 className="font-display font-bold">
                Tarifa Personalizada · {editingCustomer.firstName} {editingCustomer.lastName}
              </h3>
              <button
                type="button"
                onClick={() => setEditingCustomer(null)}
                className="p-1 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSavePricing} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-600 mb-2">
                  Tipo de lista de precios
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setAdjMode('none');
                      setAdjPercent(0);
                    }}
                    className={`py-2 px-2 rounded-xl text-xs font-bold border cursor-pointer transition ${
                      adjMode === 'none'
                        ? 'bg-[#0B1528] text-white border-[#0B1528]'
                        : 'bg-[#F4F6F9] text-slate-700 border-slate-200'
                    }`}
                  >
                    General (0%)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAdjMode('discount');
                      if (adjPercent === 0) setAdjPercent(10);
                    }}
                    className={`py-2 px-2 rounded-xl text-xs font-bold border cursor-pointer transition ${
                      adjMode === 'discount'
                        ? 'bg-lime-400 text-slate-950 border-lime-500'
                        : 'bg-[#F4F6F9] text-slate-700 border-slate-200'
                    }`}
                  >
                    Descuento (-%)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAdjMode('markup');
                      if (adjPercent === 0) setAdjPercent(10);
                    }}
                    className={`py-2 px-2 rounded-xl text-xs font-bold border cursor-pointer transition ${
                      adjMode === 'markup'
                        ? 'bg-amber-400 text-slate-950 border-amber-500'
                        : 'bg-[#F4F6F9] text-slate-700 border-slate-200'
                    }`}
                  >
                    Aumento (+%)
                  </button>
                </div>
              </div>

              {adjMode !== 'none' && (
                <>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Porcentaje de {adjMode === 'discount' ? 'descuento' : 'aumento'} (%)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={adjMode === 'discount' ? 95 : 500}
                      step="0.5"
                      required
                      value={adjPercent}
                      onChange={(e) => setAdjPercent(Number(e.target.value))}
                      className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Etiqueta de tarifa (opcional)
                    </label>
                    <input
                      type="text"
                      value={adjLabel}
                      onChange={(e) => setAdjLabel(e.target.value)}
                      placeholder="Ej: Club Asociado, Profesor, Lista Mayorista"
                      className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-sm"
                    />
                  </div>
                </>
              )}

              <div className="p-3.5 rounded-2xl bg-[#F4F6F9] border border-slate-200 text-xs text-slate-700">
                Ejemplo en tienda: un producto general de <strong>$ 100.000</strong> se mostrará y cobrará a{' '}
                <strong className="text-[#0B1528]">
                  {formatCurrency(Math.max(0, Math.round(100000 * previewFactor)))}
                </strong>{' '}
                cuando este cliente inicie sesión.
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingCustomer(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingPricing}
                  className="px-5 py-2 rounded-xl bg-[#0B1528] hover:bg-[#1D63FF] text-white text-xs font-bold cursor-pointer"
                >
                  {savingPricing ? 'Guardando...' : 'Guardar Tarifa'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function AdminSettingsTab({ onChanged }: { onChanged: () => void }) {
  const { bootstrap, notify } = useStore();
  const [form, setForm] = useState<Record<string, string>>({
    store_name: bootstrap?.settings?.store_name || 'GAMERLAND PADEL STORE',
    contact_email: bootstrap?.settings?.contact_email || '',
    whatsapp_number: bootstrap?.settings?.whatsapp_number || '',
    payment_notice: bootstrap?.settings?.payment_notice || '',
    payments_online_enabled: bootstrap?.settings?.payments_online_enabled || 'false',
  });
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(form),
      });
      notify('success', 'Configuración comercial guardada.');
      onChanged();
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSave}
      className="bg-white rounded-3xl border border-slate-200 p-6 max-w-2xl space-y-5"
    >
      <h2 className="font-display font-bold text-xl text-[#0B1528]">
        Configuración Comercial & Escalabilidad
      </h2>

      <div>
        <label className="block text-xs font-bold text-slate-700 mb-1">Nombre de la tienda</label>
        <input
          type="text"
          value={form.store_name}
          onChange={(e) => setForm({ ...form, store_name: e.target.value })}
          className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-sm"
        />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">Email comercial</label>
          <input
            type="email"
            value={form.contact_email}
            onChange={(e) => setForm({ ...form, contact_email: e.target.value })}
            className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            WhatsApp (para futura integración)
          </label>
          <input
            type="text"
            value={form.whatsapp_number}
            onChange={(e) => setForm({ ...form, whatsapp_number: e.target.value })}
            className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-sm"
          />
        </div>
      </div>
      <div>
        <label className="block text-xs font-bold text-slate-700 mb-1">
          Aviso de medios de pago en Checkout
        </label>
        <textarea
          rows={3}
          value={form.payment_notice}
          onChange={(e) => setForm({ ...form, payment_notice: e.target.value })}
          className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-sm"
        />
      </div>

      <div className="p-4 rounded-2xl bg-[#F4F6F9] text-xs text-slate-600 space-y-1">
        <p className="font-bold text-[#0B1528]">Módulos preparados para futuras ampliaciones:</p>
        <p>• Pasarela Mercado Pago y Transferencia Bancaria (desactivada inicialmente por definición comercial)</p>
        <p>• Envío por WhatsApp, Cálculo de envíos, Cupones y Precios diferenciales para Clubes</p>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B1528] hover:bg-[#1D63FF] text-white text-sm font-bold cursor-pointer"
      >
        <Save className="w-4 h-4 text-lime-400" />
        {saving ? 'Guardando...' : 'Guardar Configuración'}
      </button>
    </form>
  );
}
