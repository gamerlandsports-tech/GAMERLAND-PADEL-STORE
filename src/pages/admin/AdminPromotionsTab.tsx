import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Sparkles, Power } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useStore } from '@/context/StoreContext';
import type { Category, Product, Promotion } from '@/types/store';

export function AdminPromotionsTab({
  categories,
  onChanged,
}: {
  categories: Category[];
  onChanged: () => void;
}) {
  const { notify } = useStore();
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [showForm, setShowForm] = useState(false);

  const today = new Date().toISOString().slice(0, 10);
  const nextMonth = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

  const [form, setForm] = useState({
    name: '',
    description: '',
    discountType: 'percent' as 'percent' | 'fixed',
    discountValue: 15,
    scopeType: 'category' as 'category' | 'product',
    targetCategoryId: categories[0]?.id ?? 1,
    targetProductIds: [] as number[],
    startsAt: `${today}T00:00:00`,
    endsAt: `${nextMonth}T23:59:59`,
    showOnHome: true,
    isActive: true,
  });

  const loadData = async () => {
    const [pRes, prodRes] = await Promise.all([
      apiFetch<{ promotions: Promotion[] }>('/api/admin/promotions'),
      apiFetch<{ products: Product[] }>('/api/admin/products'),
    ]);
    setPromotions(pRes.promotions);
    setProducts(prodRes.products);
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/promotions', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      notify('success', 'Oferta / Promoción creada.');
      setShowForm(false);
      setForm({ ...form, name: '', description: '' });
      await loadData();
      onChanged();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Error al crear promoción.');
    }
  };

  const handleToggle = async (promo: Promotion) => {
    await apiFetch(`/api/admin/promotions/${promo.id}`, {
      method: 'PUT',
      body: JSON.stringify({ isActive: !promo.isActive }),
    });
    notify('success', `Promoción ${promo.isActive ? 'desactivada' : 'activada'}.`);
    await loadData();
    onChanged();
  };

  const handleDelete = async (id: number) => {
    if (!confirm('¿Eliminar esta promoción?')) return;
    await apiFetch(`/api/admin/promotions/${id}`, { method: 'DELETE' });
    notify('success', 'Promoción eliminada.');
    await loadData();
    onChanged();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-bold text-xl text-[#0B1528]">
            Ofertas y Promociones
          </h2>
          <p className="text-xs text-slate-500">
            Creá descuentos por porcentaje o monto fijo, aplicables a categorías o productos puntuales.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm(!showForm)}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B1528] hover:bg-[#1D63FF] text-white text-sm font-bold cursor-pointer"
        >
          <Plus className="w-4 h-4 text-lime-400" />
          Nueva Promoción
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="bg-white rounded-3xl border border-slate-200 p-6 space-y-4 shadow-sm"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Nombre de la promoción *
              </label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Ej: Semana de Paletas Pro 20% OFF"
                className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Descripción</label>
              <input
                type="text"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Tipo de descuento
              </label>
              <select
                value={form.discountType}
                onChange={(e) =>
                  setForm({ ...form, discountType: e.target.value as 'percent' | 'fixed' })
                }
                className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-sm"
              >
                <option value="percent">Porcentual (%)</option>
                <option value="fixed">Importe fijo ($)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Valor del descuento ({form.discountType === 'percent' ? '%' : '$'}) *
              </label>
              <input
                type="number"
                min={1}
                required
                value={form.discountValue}
                onChange={(e) => setForm({ ...form, discountValue: Number(e.target.value) })}
                className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Fecha inicio *</label>
              <input
                type="datetime-local"
                required
                value={form.startsAt.slice(0, 16)}
                onChange={(e) => setForm({ ...form, startsAt: e.target.value })}
                className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Fecha fin *</label>
              <input
                type="datetime-local"
                required
                value={form.endsAt.slice(0, 16)}
                onChange={(e) => setForm({ ...form, endsAt: e.target.value })}
                className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Aplicar sobre</label>
              <select
                value={form.scopeType}
                onChange={(e) =>
                  setForm({ ...form, scopeType: e.target.value as 'category' | 'product' })
                }
                className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-sm"
              >
                <option value="category">Toda una Categoría</option>
                <option value="product">Productos Seleccionados</option>
              </select>
            </div>
            {form.scopeType === 'category' ? (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Categoría</label>
                <select
                  value={form.targetCategoryId}
                  onChange={(e) => setForm({ ...form, targetCategoryId: Number(e.target.value) })}
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-sm"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Seleccionar productos incluidos
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto p-3 rounded-xl border border-slate-200 bg-[#F4F6F9]">
                  {products.map((p) => (
                    <label key={p.id} className="flex items-center gap-2 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.targetProductIds.includes(p.id)}
                        onChange={(e) => {
                          const next = e.target.checked
                            ? [...form.targetProductIds, p.id]
                            : form.targetProductIds.filter((id) => id !== p.id);
                          setForm({ ...form, targetProductIds: next });
                        }}
                        className="accent-[#1D63FF]"
                      />
                      <span className="truncate font-medium">{p.name}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center gap-6 pt-2">
            <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={form.showOnHome}
                onChange={(e) => setForm({ ...form, showOnHome: e.target.checked })}
                className="accent-[#1D63FF]"
              />
              Destacar ofertas en la página principal
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-[#0B1528] text-white text-xs font-bold cursor-pointer"
            >
              Guardar Promoción
            </button>
          </div>
        </form>
      )}

      {/* List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {promotions.length === 0 ? (
          <div className="md:col-span-2 bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
            No hay promociones programadas aún. También podés establecer un precio promocional individual en cada producto.
          </div>
        ) : (
          promotions.map((promo) => (
            <div
              key={promo.id}
              className="bg-white rounded-2xl border border-slate-200 p-5 flex items-start justify-between gap-4"
            >
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-lime-400 text-slate-950 text-xs font-extrabold">
                    <Sparkles className="w-3 h-3" />
                    {promo.discountType === 'percent'
                      ? `${promo.discountValue}% OFF`
                      : `-$${promo.discountValue}`}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                      promo.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {promo.isActive ? 'Activa' : 'Inactiva'}
                  </span>
                </div>
                <h3 className="font-display font-bold text-base text-[#0B1528]">{promo.name}</h3>
                {promo.description && (
                  <p className="text-xs text-slate-500 mt-0.5">{promo.description}</p>
                )}
                <p className="text-xs text-slate-400 mt-2">
                  Alcance: {promo.scopeType === 'category' ? 'Categoría' : 'Productos específicos'} · Vence:{' '}
                  {new Date(promo.endsAt).toLocaleDateString('es-AR')}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleToggle(promo)}
                  className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer"
                  title={promo.isActive ? 'Desactivar' : 'Activar'}
                >
                  <Power className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(promo.id)}
                  className="p-2 rounded-xl border border-slate-200 hover:border-rose-500 text-rose-600 cursor-pointer"
                  title="Eliminar"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
