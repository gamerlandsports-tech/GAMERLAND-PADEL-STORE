import React, { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Package, User as UserIcon, CheckCircle2, Clock, Save } from 'lucide-react';
import { useStore } from '@/context/StoreContext';
import { apiFetch, formatCurrency, ORDER_STATUS_LABELS } from '@/lib/api';
import type { Order, User } from '@/types/store';

export function AccountPage() {
  const { user, authLoading, refreshUser, notify } = useStore();
  const [tab, setTab] = useState<'orders' | 'profile'>('orders');
  const [orders, setOrders] = useState<Order[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [saving, setSaving] = useState(false);

  const [profile, setProfile] = useState({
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

  useEffect(() => {
    if (user) {
      setProfile({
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
      apiFetch<{ orders: Order[] }>('/api/store/orders/mine')
        .then((res) => setOrders(res.orders))
        .finally(() => setLoadingOrders(false));
    }
  }, [user]);

  if (authLoading) {
    return <div className="max-w-4xl mx-auto px-4 py-16 text-center text-slate-500">Cargando cuenta...</div>;
  }

  if (!user) {
    return <Navigate to="/login?redirect=/cuenta" replace />;
  }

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

  return (
    <div className="max-w-5xl mx-auto px-4 py-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="font-display font-bold text-3xl text-[#0B1528]">
            Hola, {user.firstName} {user.lastName}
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
              const st = ORDER_STATUS_LABELS[order.status] ?? {
                label: order.status,
                color: 'bg-slate-100 text-slate-800',
              };
              return (
                <div
                  key={order.id}
                  className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4"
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
                        {formatCurrency(order.total)}
                      </span>
                    </div>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {order.items.map((item) => (
                      <div key={item.id} className="py-2 flex items-center justify-between text-sm">
                        <div>
                          <span className="font-semibold text-slate-900">{item.productName}</span>
                          {item.variantLabel && (
                            <span className="text-xs text-slate-500 ml-2">({item.variantLabel})</span>
                          )}
                          <p className="text-xs text-slate-500">
                            {item.quantity} u. × {formatCurrency(item.promoUnitPrice ?? item.unitPrice)}
                          </p>
                        </div>
                        <span className="font-bold text-slate-800">
                          {formatCurrency(item.lineTotal)}
                        </span>
                      </div>
                    ))}
                  </div>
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
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Nombre</label>
              <input
                type="text"
                required
                value={profile.firstName}
                onChange={(e) => setProfile({ ...profile, firstName: e.target.value })}
                className="w-full bg-[#F4F6F9] border border-slate-200 rounded-xl px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Apellido</label>
              <input
                type="text"
                required
                value={profile.lastName}
                onChange={(e) => setProfile({ ...profile, lastName: e.target.value })}
                className="w-full bg-[#F4F6F9] border border-slate-200 rounded-xl px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Celular</label>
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
              <label className="block text-xs font-bold text-slate-700 mb-1">Provincia</label>
              <input
                type="text"
                required
                value={profile.province}
                onChange={(e) => setProfile({ ...profile, province: e.target.value })}
                className="w-full bg-[#F4F6F9] border border-slate-200 rounded-xl px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Localidad</label>
              <input
                type="text"
                required
                value={profile.city}
                onChange={(e) => setProfile({ ...profile, city: e.target.value })}
                className="w-full bg-[#F4F6F9] border border-slate-200 rounded-xl px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Código Postal</label>
              <input
                type="text"
                required
                value={profile.postalCode}
                onChange={(e) => setProfile({ ...profile, postalCode: e.target.value })}
                className="w-full bg-[#F4F6F9] border border-slate-200 rounded-xl px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Calle</label>
              <input
                type="text"
                required
                value={profile.street}
                onChange={(e) => setProfile({ ...profile, street: e.target.value })}
                className="w-full bg-[#F4F6F9] border border-slate-200 rounded-xl px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Número</label>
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
