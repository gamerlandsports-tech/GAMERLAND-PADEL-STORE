import React, { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Upload, X, Search, Sparkles, Copy } from 'lucide-react';
import { apiFetch, formatCurrency } from '@/lib/api';
import { useStore } from '@/context/StoreContext';
import type { Category, Product, ProductVariant } from '@/types/store';

interface AdminProductsTabProps {
  categories: Category[];
  initialEditId?: number | null;
  onChanged: () => void;
}

export function AdminProductsTab({
  categories,
  initialEditId,
  onChanged,
}: AdminProductsTabProps) {
  const { notify } = useStore();
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [duplicatingFrom, setDuplicatingFrom] = useState<string | null>(null);
  const [packUnitsInput, setPackUnitsInput] = useState<number>(1);

  const detectPackUnits = (name: string) => {
    const m = name.match(/\bx\s*(\d+)\s*u?\b/i);
    if (m) return Math.max(1, Number(m[1]));
    if (/cubre\s*grip/i.test(name) && /multicolor|x60/i.test(name)) return 60;
    return 1;
  };

  const [form, setForm] = useState({
    name: '',
    sku: '',
    brand: '',
    categoryId: categories[0]?.id ?? 1,
    subcategoryId: '' as string | number,
    shortDescription: '',
    description: '',
    price: 0,
    promoPrice: '' as string | number,
    stock: 10,
    images: [] as string[],
    specs: [] as { key: string; value: string }[],
    variants: [] as ProductVariant[],
    isFeatured: false,
    isBestSeller: false,
    isNewArrival: false,
    isRecommended: false,
    isActive: true,
  });

  const loadProducts = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ products: Product[] }>('/api/admin/products');
      setProducts(res.products);
      if (initialEditId) {
        const found = res.products.find((p) => p.id === initialEditId);
        if (found) openEdit(found);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProducts();
  }, []);

  const openCreate = () => {
    setEditingId(null);
    setDuplicatingFrom(null);
    setPackUnitsInput(1);
    const firstCat = categories[0];
    setForm({
      name: '',
      sku: '',
      brand: '',
      categoryId: firstCat?.id ?? 1,
      subcategoryId: '',
      shortDescription: '',
      description: '',
      price: 0,
      promoPrice: '',
      stock: 10,
      images: [firstCat?.imageUrl || '/images/cat-paletas.jpg'],
      specs: [{ key: '', value: '' }],
      variants: [],
      isFeatured: false,
      isBestSeller: false,
      isNewArrival: true,
      isRecommended: false,
      isActive: true,
    });
    setModalOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditingId(p.id);
    setDuplicatingFrom(null);
    setPackUnitsInput(detectPackUnits(p.name));
    setForm({
      name: p.name,
      sku: p.sku,
      brand: p.brand,
      categoryId: p.categoryId,
      subcategoryId: p.subcategoryId ?? '',
      shortDescription: p.shortDescription,
      description: p.description,
      price: p.price,
      promoPrice: p.promoPrice ?? '',
      stock: p.stock,
      images: p.images.length > 0 ? [...p.images] : ['/images/cat-paletas.jpg'],
      specs: Object.entries(p.specs).map(([key, value]) => ({ key, value })),
      variants: p.variants.map((v) => ({ ...v })),
      isFeatured: p.isFeatured,
      isBestSeller: p.isBestSeller,
      isNewArrival: p.isNewArrival,
      isRecommended: p.isRecommended,
      isActive: p.isActive,
    });
    setModalOpen(true);
  };

  const openDuplicate = (p: Product) => {
    setEditingId(null);
    setDuplicatingFrom(p.name);
    setPackUnitsInput(detectPackUnits(p.name));
    setForm({
      name: `${p.name} (Copia)`,
      sku: '',
      brand: p.brand,
      categoryId: p.categoryId,
      subcategoryId: p.subcategoryId ?? '',
      shortDescription: p.shortDescription,
      description: p.description,
      price: p.price,
      promoPrice: p.promoPrice ?? '',
      stock: p.stock,
      images: p.images.length > 0 ? [...p.images] : ['/images/cat-paletas.jpg'],
      specs: Object.entries(p.specs).map(([key, value]) => ({ key, value })),
      variants: p.variants.map((v, idx) => ({ ...v, id: `v-${Date.now()}-${idx}` })),
      isFeatured: p.isFeatured,
      isBestSeller: p.isBestSeller,
      isNewArrival: p.isNewArrival,
      isRecommended: p.isRecommended,
      isActive: p.isActive,
    });
    setModalOpen(true);
  };

  const handleUploadImage = async (file: File) => {
    const fd = new FormData();
    fd.append('image', file);
    try {
      const res = await apiFetch<{ url: string }>('/api/admin/upload', { method: 'POST', body: fd });
      setForm((prev) => ({ ...prev, images: [...prev.images, res.url] }));
      notify('success', 'Imagen subida correctamente.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Error subiendo imagen.');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const specsRecord: Record<string, string> = {};
    for (const s of form.specs) {
      if (s.key.trim() && s.value.trim()) specsRecord[s.key.trim()] = s.value.trim();
    }

    const payload = {
      name: form.name,
      sku: form.sku,
      brand: form.brand,
      categoryId: Number(form.categoryId),
      subcategoryId: form.subcategoryId ? Number(form.subcategoryId) : null,
      shortDescription: form.shortDescription,
      description: form.description,
      price: Number(form.price),
      promoPrice: form.promoPrice !== '' && Number(form.promoPrice) > 0 ? Number(form.promoPrice) : null,
      stock: Number(form.stock),
      images: form.images.filter(Boolean),
      specs: specsRecord,
      variants: form.variants
        .filter((v) => v.label.trim())
        .map((v) => ({
          id: v.id,
          label: v.label,
          type: v.type,
          stock: Number(v.stock),
          price: v.price != null && Number(v.price) >= 0 ? Number(v.price) : null,
        })),
      isFeatured: form.isFeatured,
      isBestSeller: form.isBestSeller,
      isNewArrival: form.isNewArrival,
      isRecommended: form.isRecommended,
      isActive: form.isActive,
    };

    try {
      if (editingId) {
        await apiFetch(`/api/admin/products/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        notify('success', 'Producto actualizado.');
      } else {
        await apiFetch('/api/admin/products', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        notify('success', 'Producto creado.');
      }
      setModalOpen(false);
      await loadProducts();
      onChanged();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Error al guardar producto.');
    }
  };

  const handleDelete = async (p: Product) => {
    if (!confirm(`¿Eliminar o archivar "${p.name}"?`)) return;
    try {
      await apiFetch(`/api/admin/products/${p.id}`, { method: 'DELETE' });
      notify('success', 'Producto eliminado.');
      await loadProducts();
      onChanged();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Error al eliminar.');
    }
  };

  const handleClearSample = async () => {
    if (!confirm('¿Eliminar todos los productos de muestra del catálogo inicial?')) return;
    await apiFetch('/api/admin/products/clear-sample', { method: 'POST' });
    notify('success', 'Catálogo de muestra limpiado.');
    await loadProducts();
    onChanged();
  };

  const selectedCategory = categories.find((c) => c.id === Number(form.categoryId));
  const filtered = products.filter(
    (p) =>
      !search.trim() ||
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.brand.toLowerCase().includes(search.toLowerCase()) ||
      p.sku.toLowerCase().includes(search.toLowerCase())
  );

  const sampleCount = products.filter((p) => p.isSample && p.isActive).length;

  return (
    <div className="space-y-6">
      {sampleCount > 0 && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-amber-950">
            <strong>Catálogo inicial de muestra activo ({sampleCount} artículos):</strong> Podés editarlos con tus precios y stock reales o limpiarlos con un clic antes de publicar.
          </div>
          <button
            type="button"
            onClick={handleClearSample}
            className="px-3.5 py-1.5 rounded-xl bg-amber-900 text-white text-xs font-bold hover:bg-amber-800 cursor-pointer"
          >
            Limpiar artículos de muestra
          </button>
        </div>
      )}

      <div className="sticky top-[186px] md:top-[194px] z-30 bg-white/95 backdrop-blur-md p-3 rounded-2xl border border-slate-200/90 shadow-md flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar producto, marca o SKU..."
            className="w-full bg-[#F4F6F9] focus:bg-white border border-slate-200 rounded-xl pl-10 pr-4 py-2.5 text-sm outline-none focus:border-[#1D63FF]"
          />
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B1528] hover:bg-[#1D63FF] text-white text-sm font-bold cursor-pointer transition shadow-sm shrink-0"
        >
          <Plus className="w-4 h-4 text-lime-400" />
          Nuevo Producto
        </button>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F4F6F9] border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="py-3 px-4">Producto</th>
                <th className="py-3 px-4">Categoría</th>
                <th className="py-3 px-4">Precio</th>
                <th className="py-3 px-4">Stock</th>
                <th className="py-3 px-4">Secciones</th>
                <th className="py-3 px-4">Estado</th>
                <th className="py-3 px-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    Cargando productos...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No hay productos para mostrar.
                  </td>
                </tr>
              ) : (
                filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <img
                          src={p.images[0] || '/images/cat-paletas.jpg'}
                          alt={p.name}
                          className="w-11 h-11 rounded-lg object-cover bg-[#F4F6F9]"
                        />
                        <div>
                          <p className="font-bold text-[#0B1528] line-clamp-1">{p.name}</p>
                          <p className="text-xs text-slate-500">
                            {p.brand} · {p.sku}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <span className="font-semibold text-slate-800">{p.categoryName}</span>
                      {p.subcategoryName && (
                        <span className="block text-slate-400">{p.subcategoryName}</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-bold text-[#0B1528]">
                        {formatCurrency(p.effectivePrice)}
                      </span>
                      {p.hasOffer && (
                        <span className="block text-xs text-slate-400 line-through">
                          {formatCurrency(p.price)}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                          p.stock <= 0
                            ? 'bg-rose-100 text-rose-800'
                            : p.stock <= 5
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {p.stock} u.
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap gap-1 max-w-[170px]">
                        {p.isFeatured && (
                          <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px] font-bold">
                            Destacado
                          </span>
                        )}
                        {p.hasOffer && (
                          <span className="px-1.5 py-0.5 rounded bg-lime-200 text-slate-900 text-[10px] font-bold">
                            Oferta
                          </span>
                        )}
                        {p.isBestSeller && (
                          <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 text-[10px] font-bold">
                            Top Ventas
                          </span>
                        )}
                        {p.isNewArrival && (
                          <span className="px-1.5 py-0.5 rounded bg-cyan-50 text-cyan-700 text-[10px] font-bold">
                            Nuevo
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                          p.isActive ? 'bg-lime-400/30 text-slate-900' : 'bg-slate-200 text-slate-500'
                        }`}
                      >
                        {p.isActive ? 'Activo' : 'Oculto'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                      <button
                        type="button"
                        onClick={() => openDuplicate(p)}
                        className="p-2 rounded-lg hover:bg-lime-100 text-slate-600 hover:text-[#0B1528] cursor-pointer"
                        title="Duplicar producto (ej. otro color)"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(p)}
                        className="p-2 rounded-lg hover:bg-blue-50 text-slate-600 hover:text-[#1D63FF] cursor-pointer"
                        title="Editar"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(p)}
                        className="p-2 rounded-lg hover:bg-rose-50 text-slate-600 hover:text-rose-600 cursor-pointer"
                        title="Eliminar"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Product Form Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-3xl shadow-2xl max-w-3xl w-full max-h-[92vh] overflow-y-auto">
            <div className="sticky top-0 z-10 px-6 py-4 bg-[#0B1528] text-white flex items-center justify-between">
              <h3 className="font-display font-bold text-lg">
                {editingId
                  ? 'Editar Producto'
                  : duplicatingFrom
                  ? 'Duplicar Producto'
                  : 'Crear Nuevo Producto'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-5">
              {duplicatingFrom && (
                <div className="p-3.5 rounded-2xl bg-blue-50 border border-blue-200 text-xs text-slate-800">
                  Duplicando desde <strong>{duplicatingFrom}</strong>. Cambiá el color, nombre o foto y guardá para crear el nuevo producto sin volver a cargar todo.
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nombre del producto *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Marca *</label>
                  <input
                    type="text"
                    required
                    value={form.brand}
                    onChange={(e) => setForm({ ...form, brand: e.target.value })}
                    className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">SKU / Código</label>
                  <input
                    type="text"
                    value={form.sku}
                    onChange={(e) => setForm({ ...form, sku: e.target.value })}
                    className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Categoría *</label>
                  <select
                    value={form.categoryId}
                    onChange={(e) =>
                      setForm({ ...form, categoryId: Number(e.target.value), subcategoryId: '' })
                    }
                    className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-sm"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Subcategoría
                  </label>
                  <select
                    value={form.subcategoryId}
                    onChange={(e) => setForm({ ...form, subcategoryId: e.target.value })}
                    className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-sm"
                  >
                    <option value="">Sin subcategoría</option>
                    {selectedCategory?.subcategories.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Precio ($) *</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: Number(e.target.value) })}
                    className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Precio Promocional (opcional)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={form.promoPrice}
                    onChange={(e) => setForm({ ...form, promoPrice: e.target.value })}
                    placeholder="Dejar vacío si no tiene oferta"
                    className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Stock *</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={form.stock}
                    onChange={(e) => setForm({ ...form, stock: Number(e.target.value) })}
                    className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Descripción breve (tarjeta, opcional)
                </label>
                <input
                  type="text"
                  value={form.shortDescription}
                  onChange={(e) => setForm({ ...form, shortDescription: e.target.value })}
                  placeholder="Resumen corto opcional para la tarjeta..."
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Descripción completa (opcional)
                </label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Detalle completo opcional..."
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-sm"
                />
              </div>

              {/* Images */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-2">
                  Fotografías del producto
                </label>
                <div className="flex flex-wrap gap-3 mb-2">
                  {form.images.map((img, idx) => (
                    <div key={`${img}-${idx}`} className="relative w-20 h-20 rounded-xl border overflow-hidden">
                      <img src={img} alt="" className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            images: prev.images.filter((_, i) => i !== idx),
                          }))
                        }
                        className="absolute top-1 right-1 bg-rose-600 text-white rounded-full p-0.5 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                  <label className="w-20 h-20 rounded-xl border-2 border-dashed border-slate-300 hover:border-[#1D63FF] flex flex-col items-center justify-center text-xs font-semibold text-slate-500 cursor-pointer">
                    <Upload className="w-4 h-4 mb-1" />
                    Subir
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => e.target.files?.[0] && handleUploadImage(e.target.files[0])}
                    />
                  </label>
                </div>
              </div>

              {/* Variants */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-bold text-slate-700">
                    Variantes (talle, color, peso, pack o venta por unidad)
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        variants: [
                          ...prev.variants,
                          { id: `v-${Date.now()}`, label: '', type: 'Talle', stock: 5, price: null },
                        ],
                      }))
                    }
                    className="text-xs font-bold text-[#1D63FF] hover:underline cursor-pointer"
                  >
                    + Agregar variante
                  </button>
                </div>

                {/* Quick Generator for Unit Sale (+15%) */}
                <div className="mb-3 p-3 rounded-xl bg-blue-50/70 border border-blue-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-[#0B1528]">Venta por unidad (+15%):</span>
                    <label className="inline-flex items-center gap-1 text-slate-600">
                      Unid. en el paquete:
                      <input
                        type="number"
                        min={1}
                        value={packUnitsInput}
                        onChange={(e) => setPackUnitsInput(Math.max(1, Number(e.target.value)))}
                        className="w-16 bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs font-bold"
                      />
                    </label>
                    <span className="text-slate-600">
                      → Unidad:{' '}
                      <strong className="text-[#0B1528]">
                        {formatCurrency(Math.round((Number(form.price || 0) / Math.max(1, packUnitsInput)) * 1.15))}
                      </strong>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const units = Math.max(1, packUnitsInput);
                      const unitPrice = Math.round((Number(form.price || 0) / units) * 1.15);
                      setForm((prev) => {
                        const next = [...prev.variants];
                        if (next.length === 0 && units > 1) {
                          next.push({
                            id: `v-pack-${Date.now()}`,
                            type: 'Presentación',
                            label: `Pack / Caja x${units} u.`,
                            stock: Number(prev.stock || 10),
                            price: Number(prev.price || 0),
                          });
                        }
                        next.push({
                          id: `v-unit-${Date.now()}`,
                          type: 'Presentación',
                          label: 'Por Unidad (1 u.)',
                          stock: Math.max(Number(prev.stock || 10), units),
                          price: unitPrice,
                        });
                        return { ...prev, variants: next };
                      });
                      notify('success', 'Opción de venta por unidad (+15%) agregada.');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#0B1528] hover:bg-[#1D63FF] text-lime-400 hover:text-white font-bold cursor-pointer transition"
                  >
                    + Agregar Unidad (+15%)
                  </button>
                </div>

                <div className="space-y-2">
                  {form.variants.map((v, idx) => (
                    <div key={v.id} className="grid grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        placeholder="Tipo (Talle/Color/Presentación)"
                        value={v.type}
                        onChange={(e) => {
                          const copy = [...form.variants];
                          copy[idx].type = e.target.value;
                          setForm({ ...form, variants: copy });
                        }}
                        className="col-span-3 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs"
                      />
                      <input
                        type="text"
                        placeholder="Etiqueta (Ej: Por Unidad / 41)"
                        value={v.label}
                        onChange={(e) => {
                          const copy = [...form.variants];
                          copy[idx].label = e.target.value;
                          setForm({ ...form, variants: copy });
                        }}
                        className="col-span-4 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs"
                      />
                      <input
                        type="number"
                        min={0}
                        placeholder="Precio ($ opc.)"
                        value={v.price ?? ''}
                        onChange={(e) => {
                          const copy = [...form.variants];
                          copy[idx].price = e.target.value === '' ? null : Number(e.target.value);
                          setForm({ ...form, variants: copy });
                        }}
                        className="col-span-2 border border-slate-300 rounded-lg px-2 py-1.5 text-xs"
                      />
                      <input
                        type="number"
                        min={0}
                        placeholder="Stock"
                        value={v.stock}
                        onChange={(e) => {
                          const copy = [...form.variants];
                          copy[idx].stock = Number(e.target.value);
                          setForm({ ...form, variants: copy });
                        }}
                        className="col-span-2 border border-slate-300 rounded-lg px-2 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setForm({
                            ...form,
                            variants: form.variants.filter((_, i) => i !== idx),
                          })
                        }
                        className="col-span-1 text-rose-500 flex justify-center cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Technical Specs */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-bold text-slate-700">
                    Características técnicas (para ficha y filtros)
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({ ...prev, specs: [...prev.specs, { key: '', value: '' }] }))
                    }
                    className="text-xs font-bold text-[#1D63FF] hover:underline cursor-pointer"
                  >
                    + Agregar característica
                  </button>
                </div>
                <div className="space-y-2">
                  {form.specs.map((s, idx) => (
                    <div key={idx} className="grid grid-cols-11 gap-2 items-center">
                      <input
                        type="text"
                        placeholder="Ej: Forma"
                        value={s.key}
                        onChange={(e) => {
                          const copy = [...form.specs];
                          copy[idx].key = e.target.value;
                          setForm({ ...form, specs: copy });
                        }}
                        className="col-span-5 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs"
                      />
                      <input
                        type="text"
                        placeholder="Ej: Diamante"
                        value={s.value}
                        onChange={(e) => {
                          const copy = [...form.specs];
                          copy[idx].value = e.target.value;
                          setForm({ ...form, specs: copy });
                        }}
                        className="col-span-5 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setForm({ ...form, specs: form.specs.filter((_, i) => i !== idx) })
                        }
                        className="col-span-1 text-rose-500 flex justify-center cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Placement Checkboxes */}
              <div className="p-4 rounded-2xl bg-[#F4F6F9] grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs font-bold text-slate-800">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                    className="accent-[#1D63FF]"
                  />
                  Producto Activo
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isFeatured}
                    onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })}
                    className="accent-[#1D63FF]"
                  />
                  <Sparkles className="w-3.5 h-3.5 text-[#1D63FF]" />
                  Destacado en Portada
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isBestSeller}
                    onChange={(e) => setForm({ ...form, isBestSeller: e.target.checked })}
                    className="accent-[#1D63FF]"
                  />
                  Más Vendido
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isNewArrival}
                    onChange={(e) => setForm({ ...form, isNewArrival: e.target.checked })}
                    className="accent-[#1D63FF]"
                  />
                  Nuevo Ingreso
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isRecommended}
                    onChange={(e) => setForm({ ...form, isRecommended: e.target.checked })}
                    className="accent-[#1D63FF]"
                  />
                  Recomendado
                </label>
              </div>

              <div className="sticky bottom-0 z-10 bg-white/95 backdrop-blur-md flex justify-end gap-2 pt-3 pb-4 -mx-6 px-6 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-6 py-2 rounded-xl bg-[#0B1528] hover:bg-[#1D63FF] text-white text-sm font-bold cursor-pointer"
                >
                  {editingId ? 'Guardar Cambios' : 'Crear Producto'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
