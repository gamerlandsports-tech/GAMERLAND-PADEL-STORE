import React, { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  Package,
  User as UserIcon,
  CheckCircle2,
  Clock,
  Save,
  Plus,
  Minus,
  Trash2,
  ShoppingCart,
  AlertCircle,
} from 'lucide-react';
import { useStore } from '@/context/StoreContext';
import { apiFetch, formatCurrency, ORDER_STATUS_LABELS } from '@/lib/api';
import type { Order, User } from '@/types/store';

export function AccountPage() {
  const { user, authLoading, refreshUser, loadDraftIntoCart, notify } = useStore();
  const navigate = useNavigate();
  const [tab, setTab] = useState<'orders' | 'profile'>('orders');
  const [orders, setOrders] = useState<Order[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [saving, setSaving] = useState(false);

  const [profile, setProfile] = useState({
    email: '',
    firstName: '',
    lastName: '',
    phone: '',
    province: '',
    city: '',
    postalCode: '',
    street: '',
    streetNumber: '',
    floorApt: '',
    addressNotes: '',
    clubName: '',
  });

  const fetchOrders = async () => {
    setLoadingOrders(true);
    try {
      const res = await apiFetch<{ orders: Order[] }>('/api/store/orders/mine');
      setOrders(res.orders);
    } finally {
      setLoadingOrders(false);
    }
  };

  useEffect(() => {
    if (user) {
      setProfile({
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        phone: user.phone,
        province: user.province,
        city: user.city,
        postalCode: user.postalCode,
        street: user.street,
        streetNumber: user.streetNumber,
        floorApt: user.floorApt,
        addressNotes: user.addressNotes,
        clubName: user.clubName,
      });
      fetchOrders();
    }
  }, [user]);

  if (authLoading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center text-slate-500">
        Cargando cuenta...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login?redirect=/cuenta" replace />;
  }

  const isProfileComplete = Boolean(
    user.email &&
      user.firstName &&
      user.lastName &&
      user.phone &&
      user.province &&
      user.city &&
      user.postalCode &&
      user.street &&
      user.streetNumber
  );

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch<{ user: User }>('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify(profile),
      });
      await refreshUser();
      notify('success', 'Tus datos se actualizaron correctamente.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Error al actualizar perfil.');
    } finally {
      setSaving(false);
    }
  };

  const updateLocalDraftQty = (orderId: number, itemIndex: number, delta: number) => {
    setOrders((prev) =>
      prev.map((o) => {
        if (o.id !== orderId) return o;
        const nextItems = o.items
          .map((item, idx) =>
            idx === itemIndex ? { ...item, quantity: Math.max(0, item.quantity + delta) } : item
          )
          .filter((item) => item.quantity > 0);
        return { ...o, items: nextItems };
      })
    );
  };

  const handleSaveDraftOrder = async (order: Order) => {
    if (order.items.length === 0) {
      notify('error', 'El pedido debe tener al menos 1 producto o podés eliminarlo.');
      return;
    }
    try {
      await apiFetch(`/api/store/orders/${order.id}/draft`, {
        method: 'PUT',
        body: JSON.stringify({
          items: order.items.map((i) => ({
            productId: i.productId,
            variantLabel: i.variantLabel,
            quantity: i.quantity,
            looseQuantity: i.looseQuantity ?? 0,
          })),
          notes: order.notes,
          shippingAddress: order.shippingAddress,
        }),
      });
      notify('success', `Pedido guardado #${order.orderNumber} actualizado.`);
      await fetchOrders();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Error al actualizar pedido.');
    }
  };

  const handleDeleteDraft = async (orderId: number) => {
    if (!confirm('¿Eliminar este pedido guardado sin confirmar?')) return;
    try {
      await apiFetch(`/api/store/orders/${orderId}/draft`, { method: 'DELETE' });
      notify('info', 'Pedido guardado eliminado.');
      await fetchOrders();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'No se pudo eliminar.');
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="font-display font-bold text-3xl text-[#0B1528]">
            Hola, {user.firstName ? `${user.firstName} ${user.lastName}` : user.email}
          </h1>
          <div className="flex items-center flex-wrap gap-2.5 mt-1 text-sm text-slate-500">
            <span>{user.email}</span>
            {user.emailVerified ? (
              <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Correo verificado
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-full">
                <Clock className="w-3.5 h-3.5" />
                Verificación pendiente
              </span>
            )}
            {(user.priceAdjustmentPercent ?? 0) < 0 && (
              <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-950 bg-lime-400 px-2.5 py-0.5 rounded-full">
                {user.pricingLabel ? `${user.pricingLabel}: ` : 'Beneficio especial: '}
                {user.priceAdjustmentPercent}% en todo el catálogo
              </span>
            )}
            {(user.priceAdjustmentPercent ?? 0) >= 0 && user.pricingLabel && (
              <span className="inline-flex items-center gap-1 text-xs font-bold text-[#1D63FF] bg-blue-50 px-2.5 py-0.5 rounded-full">
                Lista asignada: {user.pricingLabel}
              </span>
            )}
          </div>
        </div>
        {user.role === 'admin' && (
          <Link
            to="/admin"
            className="px-4 py-2 rounded-xl bg-[#0B1528] text-lime-400 text-sm font-bold"
          >
            Ir al Panel de Administración →
          </Link>
        )}
      </div>

      {!isProfileComplete && (
        <div className="mb-6 p-4 rounded-2xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-amber-950">
            <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>
              <strong>Tu perfil está incompleto:</strong> Podés guardar pedidos sin confirmar cuando quieras, pero para confirmar y enviar un pedido vas a necesitar completar tu nombre, celular y domicilio de entrega.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setTab('profile')}
            className="px-3.5 py-1.5 rounded-xl bg-amber-900 text-white text-xs font-bold cursor-pointer"
          >
            Completar datos ahora
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-2 mb-6 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setTab('orders')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition cursor-pointer ${
            tab === 'orders' ? 'bg-[#0B1528] text-white' : 'bg-[#F4F6F9] text-slate-700'
          }`}
        >
          <Package className="w-4 h-4" />
          Mis Pedidos ({orders.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('profile')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition cursor-pointer ${
            tab === 'profile' ? 'bg-[#0B1528] text-white' : 'bg-[#F4F6F9] text-slate-700'
          }`}
        >
          <UserIcon className="w-4 h-4" />
          Editar Perfil y Dirección
        </button>
      </div>

      {tab === 'orders' ? (
        <div className="space-y-4">
          {loadingOrders ? (
            <div className="h-40 rounded-2xl bg-slate-100 animate-pulse" />
          ) : orders.length === 0 ? (
            <div className="bg-[#F4F6F9] rounded-3xl p-10 text-center">
              <p className="font-display font-bold text-lg text-slate-900 mb-2">
                Todavía no realizaste ningún pedido
              </p>
              <Link
                to="/"
                className="inline-flex mt-3 px-5 py-2.5 rounded-xl bg-[#0B1528] text-white text-sm font-bold"
              >
                Explorar catálogo
              </Link>
            </div>
          ) : (
            orders.map((order) => {
              const isDraft = order.status === 'borrador';
              const st = ORDER_STATUS_LABELS[order.status] ?? {
                label: order.status,
                color: 'bg-slate-100 text-slate-800',
              };
              const liveDraftTotal = isDraft
                ? order.items.reduce(
                    (acc, i) =>
                      acc + (i.currentEffectivePrice ?? i.promoUnitPrice ?? i.unitPrice) * i.quantity,
                    0
                  )
                : order.total;

              return (
                <div
                  key={order.id}
                  className={`bg-white rounded-2xl border p-5 shadow-xs space-y-4 ${
                    isDraft ? 'border-blue-300 bg-blue-50/20' : 'border-slate-200'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                    <div>
                      <span className="font-display font-bold text-base text-[#0B1528]">
                        Pedido #{order.orderNumber}
                      </span>
                      <p className="text-xs text-slate-400">
                        {new Date(order.createdAt).toLocaleString('es-AR')}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className={`px-3 py-1 rounded-full border text-xs font-bold ${st.color}`}>
                        {st.label}
                      </span>
                      <span className="font-display font-bold text-lg text-[#0B1528]">
                        {formatCurrency(liveDraftTotal)}
                      </span>
                    </div>
                  </div>

                  {isDraft && (
                    <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-950">
                      Este pedido está guardado sin confirmar. Podés modificar cantidades, sumar más productos o completar tus datos cuando quieras enviarlo.
                    </div>
                  )}

                  <div className="divide-y divide-slate-100">
                    {order.items.map((item, idx) => (
                      <div key={item.id} className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-sm">
                        <div className="min-w-0 flex-1">
                          <span className="font-semibold text-slate-900">{item.productName}</span>
                          {item.variantLabel && (
                            <span className="text-xs text-slate-500 ml-2">({item.variantLabel})</span>
                          )}
                          <p className="text-xs text-slate-500">
                            {item.quantity} u. ×{' '}
                            {formatCurrency(
                              isDraft
                                ? item.currentEffectivePrice ?? item.promoUnitPrice ?? item.unitPrice
                                : item.promoUnitPrice ?? item.unitPrice
                            )}
                            {(item.looseQuantity ?? 0) > 0 &&
                              ` + ${item.looseQuantity} suelta(s) × ${formatCurrency(
                                isDraft
                                  ? item.currentLooseUnitPrice ?? item.looseUnitPrice ?? 0
                                  : item.looseUnitPrice ?? 0
                              )}`}
                          </p>
                        </div>

                        {isDraft && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => updateLocalDraftQty(order.id, idx, -1)}
                              className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-7 text-center text-xs font-bold">{item.quantity}</span>
                            <button
                              type="button"
                              onClick={() => updateLocalDraftQty(order.id, idx, 1)}
                              className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}

                        <span className="font-bold text-slate-800">
                          {formatCurrency(
                            isDraft
                              ? (item.currentEffectivePrice ?? item.promoUnitPrice ?? item.unitPrice) *
                                  item.quantity
                              : item.lineTotal
                          )}
                        </span>
                      </div>
                    ))}
                  </div>

                  {isDraft && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200">
                      <button
                        type="button"
                        onClick={() => handleDeleteDraft(order.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Descartar borrador
                      </button>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleSaveDraftOrder(order)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 cursor-pointer"
                        >
                          <Save className="w-3.5 h-3.5" />
                          Guardar cambios
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            loadDraftIntoCart(order);
                            navigate('/checkout');
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-lime-400 hover:bg-lime-300 text-slate-950 text-xs font-bold cursor-pointer"
                        >
                          <ShoppingCart className="w-3.5 h-3.5" />
                          Agregar productos / Confirmar
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      ) : (
        <form
          onSubmit={handleSaveProfile}
          className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 space-y-6"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Correo electrónico *
              </label>
              <input
                type="email"
                required
                value={profile.email}
                onChange={(e) => setProfile({ ...profile, email: e.target.value })}
                className="w-full bg-[#F4F6F9] border border-slate-200 rounded-xl px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Nombre *</label>
              <input
                type="text"
                required
                value={profile.firstName}
                onChange={(e) => setProfile({ ...profile, firstName: e.target.value })}
                className="w-full bg-[#F4F6F9] border border-slate-200 rounded-xl px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Apellido *</label>
              <input
                type="text"
                required
                value={profile.lastName}
                onChange={(e) => setProfile({ ...profile, lastName: e.target.value })}
                className="w-full bg-[#F4F6F9] border border-slate-200 rounded-xl px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Celular *</label>
              <input
                type="text"
                required
                value={profile.phone}
                onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
                className="w-full bg-[#F4F6F9] border border-slate-200 rounded-xl px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Club de Pádel (opcional)
              </label>
              <input
                type="text"
                value={profile.clubName}
                onChange={(e) => setProfile({ ...profile, clubName: e.target.value })}
                className="w-full bg-[#F4F6F9] border border-slate-200 rounded-xl px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Provincia *</label>
              <input
                type="text"
                required
                value={profile.province}
                onChange={(e) => setProfile({ ...profile, province: e.target.value })}
                className="w-full bg-[#F4F6F9] border border-slate-200 rounded-xl px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Localidad *</label>
              <input
                type="text"
                required
                value={profile.city}
                onChange={(e) => setProfile({ ...profile, city: e.target.value })}
                className="w-full bg-[#F4F6F9] border border-slate-200 rounded-xl px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Código Postal *</label>
              <input
                type="text"
                required
                value={profile.postalCode}
                onChange={(e) => setProfile({ ...profile, postalCode: e.target.value })}
                className="w-full bg-[#F4F6F9] border border-slate-200 rounded-xl px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Calle *</label>
              <input
                type="text"
                required
                value={profile.street}
                onChange={(e) => setProfile({ ...profile, street: e.target.value })}
                className="w-full bg-[#F4F6F9] border border-slate-200 rounded-xl px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Número *</label>
              <input
                type="text"
                required
                value={profile.streetNumber}
                onChange={(e) => setProfile({ ...profile, streetNumber: e.target.value })}
                className="w-full bg-[#F4F6F9] border border-slate-200 rounded-xl px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Piso / Depto</label>
              <input
                type="text"
                value={profile.floorApt}
                onChange={(e) => setProfile({ ...profile, floorApt: e.target.value })}
                className="w-full bg-[#F4F6F9] border border-slate-200 rounded-xl px-3.5 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Referencias de entrega
              </label>
              <input
                type="text"
                value={profile.addressNotes}
                onChange={(e) => setProfile({ ...profile, addressNotes: e.target.value })}
                className="w-full bg-[#F4F6F9] border border-slate-200 rounded-xl px-3.5 py-2 text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#0B1528] hover:bg-[#1D63FF] text-white font-bold text-sm cursor-pointer transition"
          >
            <Save className="w-4 h-4 text-lime-400" />
            {saving ? 'Guardando...' : 'Guardar Perfil'}
          </button>
        </form>
      )}
    </div>
  );
}
