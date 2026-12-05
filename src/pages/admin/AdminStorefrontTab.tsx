import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, ArrowUp, ArrowDown, Eye, EyeOff } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useStore } from '@/context/StoreContext';
import {
  InlineBannerModal,
  InlineCategoryModal,
  InlineSectionModal,
} from '@/components/AdminInlineModals';
import type { Banner, Category, HomeSection } from '@/types/store';

export function AdminStorefrontTab({ onChanged }: { onChanged: () => void }) {
  const { notify } = useStore();
  const [banners, setBanners] = useState<Banner[]>([]);
  const [sections, setSections] = useState<HomeSection[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);

  const [editBanner, setEditBanner] = useState<Banner | null>(null);
  const [editCategory, setEditCategory] = useState<Category | null>(null);
  const [editSection, setEditSection] = useState<HomeSection | null>(null);

  const [newSubName, setNewSubName] = useState<Record<number, string>>({});
  const [newCategoryName, setNewCategoryName] = useState('');

  const loadAll = async () => {
    const [bRes, sRes, cRes] = await Promise.all([
      apiFetch<{ banners: Banner[] }>('/api/admin/banners'),
      apiFetch<{ sections: HomeSection[] }>('/api/admin/sections'),
      apiFetch<{ categories: Category[] }>('/api/admin/categories'),
    ]);
    setBanners(bRes.banners);
    setSections(sRes.sections);
    setCategories(cRes.categories);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const refreshAll = async () => {
    await loadAll();
    onChanged();
  };

  const handleMoveSection = async (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= sections.length) return;
    const copy = [...sections];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    const order = copy.map((s, idx) => ({ sectionKey: s.sectionKey, sortOrder: idx + 1 }));
    await apiFetch('/api/admin/sections/reorder', {
      method: 'PUT',
      body: JSON.stringify({ order }),
    });
    notify('success', 'Orden de secciones actualizado.');
    await refreshAll();
  };

  const handleToggleSection = async (sec: HomeSection) => {
    await apiFetch(`/api/admin/sections/${sec.sectionKey}`, {
      method: 'PUT',
      body: JSON.stringify({ isActive: !sec.isActive }),
    });
    notify('success', `Sección "${sec.title}" ${sec.isActive ? 'ocultada' : 'activada'}.`);
    await refreshAll();
  };

  const handleAddBanner = async () => {
    await apiFetch('/api/admin/banners', {
      method: 'POST',
      body: JSON.stringify({
        title: 'NUEVA CAMPAÑA DE TEMPORADA',
        subtitle: 'Editá este texto y subí tu imagen promocional.',
        badgeText: 'LANZAMIENTO',
        buttonText: 'Ver Productos',
        targetUrl: '/categoria/paletas',
        imageUrl: '/images/hero-main.jpg',
        sortOrder: banners.length + 1,
        isActive: true,
      }),
    });
    notify('success', 'Nuevo banner creado.');
    await refreshAll();
  };

  const handleDeleteBanner = async (id: number) => {
    if (!confirm('¿Eliminar este banner?')) return;
    await apiFetch(`/api/admin/banners/${id}`, { method: 'DELETE' });
    notify('success', 'Banner eliminado.');
    await refreshAll();
  };

  const handleAddCategory = async () => {
    if (!newCategoryName.trim()) return;
    await apiFetch('/api/admin/categories', {
      method: 'POST',
      body: JSON.stringify({
        name: newCategoryName.trim(),
        description: 'Nueva categoría de productos Gamerland Padel Store.',
        sortOrder: categories.length + 1,
      }),
    });
    setNewCategoryName('');
    notify('success', 'Categoría creada.');
    await refreshAll();
  };

  const handleAddSubcategory = async (categoryId: number) => {
    const name = (newSubName[categoryId] ?? '').trim();
    if (!name) return;
    await apiFetch('/api/admin/subcategories', {
      method: 'POST',
      body: JSON.stringify({ categoryId, name }),
    });
    setNewSubName((prev) => ({ ...prev, [categoryId]: '' }));
    notify('success', 'Subcategoría agregada.');
    await refreshAll();
  };

  const handleDeleteSubcategory = async (subId: number) => {
    await apiFetch(`/api/admin/subcategories/${subId}`, { method: 'DELETE' });
    notify('success', 'Subcategoría eliminada.');
    await refreshAll();
  };

  return (
    <div className="space-y-10">
      {/* 1. Home Sections Order & Visibility */}
      <section className="bg-white rounded-3xl border border-slate-200 p-6">
        <div className="mb-4">
          <h2 className="font-display font-bold text-xl text-[#0B1528]">
            Secciones de la Pantalla Principal
          </h2>
          <p className="text-xs text-slate-500">
            Activá, desactivá, editá textos y reordená los bloques comerciales de la portada.
          </p>
        </div>

        <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
          {sections.map((sec, idx) => (
            <div
              key={sec.sectionKey}
              className="p-3.5 flex flex-wrap items-center justify-between gap-3 bg-white hover:bg-slate-50"
            >
              <div className="flex items-center gap-3">
                <span className="w-7 h-7 rounded-lg bg-[#F4F6F9] text-xs font-bold flex items-center justify-center text-slate-600">
                  {idx + 1}
                </span>
                <div>
                  <p className="font-bold text-sm text-[#0B1528]">{sec.title}</p>
                  <p className="text-xs text-slate-400">
                    Clave: {sec.sectionKey} · Máx: {sec.maxItems} ítems
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleMoveSection(idx, -1)}
                  disabled={idx === 0}
                  className="p-2 rounded-lg border border-slate-200 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                >
                  <ArrowUp className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleMoveSection(idx, 1)}
                  disabled={idx === sections.length - 1}
                  className="p-2 rounded-lg border border-slate-200 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                >
                  <ArrowDown className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleSection(sec)}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    sec.isActive
                      ? 'bg-lime-400/30 text-slate-900'
                      : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {sec.isActive ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  {sec.isActive ? 'Visible' : 'Oculta'}
                </button>
                <button
                  type="button"
                  onClick={() => setEditSection(sec)}
                  className="p-2 rounded-lg bg-[#0B1528] text-lime-400 hover:bg-[#1D63FF] hover:text-white cursor-pointer"
                >
                  <Pencil className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 2. Hero Banners */}
      <section className="bg-white rounded-3xl border border-slate-200 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="font-display font-bold text-xl text-[#0B1528]">Banners Principales</h2>
            <p className="text-xs text-slate-500">
              Modificá imagen, título, subtítulo, botón, enlace destino y orden de aparición.
            </p>
          </div>
          <button
            type="button"
            onClick={handleAddBanner}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B1528] hover:bg-[#1D63FF] text-white text-xs font-bold cursor-pointer"
          >
            <Plus className="w-4 h-4 text-lime-400" />
            Agregar Banner
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {banners.map((b) => (
            <div key={b.id} className="rounded-2xl border border-slate-200 overflow-hidden bg-[#F9FAFC]">
              <div className="relative h-36 bg-slate-900">
                <img src={b.imageUrl} alt={b.title} className="w-full h-full object-cover opacity-80" />
                <span
                  className={`absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                    b.isActive ? 'bg-lime-400 text-slate-950' : 'bg-slate-800 text-white'
                  }`}
                >
                  {b.isActive ? `Activo · Orden #${b.sortOrder}` : 'Desactivado'}
                </span>
              </div>
              <div className="p-4 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-display font-bold text-sm text-[#0B1528] truncate">
                    {b.title}
                  </h3>
                  <p className="text-xs text-slate-500 line-clamp-2 mt-0.5">{b.subtitle}</p>
                  <p className="text-[11px] text-[#1D63FF] font-semibold mt-1">
                    Botón: "{b.buttonText}" → {b.targetUrl}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setEditBanner(b)}
                    className="p-2 rounded-lg bg-white border border-slate-200 hover:border-[#1D63FF] text-slate-700 cursor-pointer"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteBanner(b.id)}
                    className="p-2 rounded-lg bg-white border border-slate-200 hover:border-rose-500 text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Categories & Subcategories */}
      <section className="bg-white rounded-3xl border border-slate-200 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="font-display font-bold text-xl text-[#0B1528]">
              Categorías y Subcategorías
            </h2>
            <p className="text-xs text-slate-500">
              Administrá imágenes, visibilidad y subcategorías de cada rubro.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              placeholder="Nueva categoría..."
              className="border border-slate-300 rounded-xl px-3 py-2 text-xs"
            />
            <button
              type="button"
              onClick={handleAddCategory}
              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-[#0B1528] text-white text-xs font-bold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-lime-400" />
              Crear
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {categories.map((cat) => (
            <div key={cat.id} className="rounded-2xl border border-slate-200 p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={cat.imageUrl}
                    alt={cat.name}
                    className="w-14 h-14 rounded-xl object-cover bg-[#F4F6F9] border"
                  />
                  <div className="min-w-0">
                    <h3 className="font-display font-bold text-sm text-[#0B1528] truncate">
                      {cat.name}
                    </h3>
                    <span
                      className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        cat.isActive ? 'bg-lime-200 text-slate-900' : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {cat.isActive ? `Visible · Orden ${cat.sortOrder}` : 'Oculta'}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEditCategory(cat)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#F4F6F9] hover:bg-[#0B1528] hover:text-lime-400 text-xs font-bold transition cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Editar
                </button>
              </div>

              {/* Subcategories */}
              <div className="pt-2 border-t border-slate-100">
                <p className="text-[11px] font-bold uppercase text-slate-400 mb-2">Subcategorías</p>
                <div className="flex flex-wrap gap-1.5 mb-2.5">
                  {cat.subcategories.map((sub) => (
                    <span
                      key={sub.id}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F4F6F9] text-xs font-medium text-slate-800"
                    >
                      {sub.name}
                      <button
                        type="button"
                        onClick={() => handleDeleteSubcategory(sub.id)}
                        className="text-slate-400 hover:text-rose-600 cursor-pointer"
                        title="Eliminar subcategoría"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={newSubName[cat.id] ?? ''}
                    onChange={(e) =>
                      setNewSubName((prev) => ({ ...prev, [cat.id]: e.target.value }))
                    }
                    placeholder="Agregar subcategoría..."
                    className="flex-1 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddSubcategory(cat.id)}
                    className="px-3 py-1.5 rounded-lg bg-[#0B1528] text-white text-xs font-bold cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {editBanner && (
        <InlineBannerModal
          banner={editBanner}
          onClose={() => setEditBanner(null)}
          onSaved={refreshAll}
        />
      )}
      {editCategory && (
        <InlineCategoryModal
          category={editCategory}
          onClose={() => setEditCategory(null)}
          onSaved={refreshAll}
        />
      )}
      {editSection && (
        <InlineSectionModal
          section={editSection}
          allSections={sections}
          onClose={() => setEditSection(null)}
          onSaved={refreshAll}
        />
      )}
    </div>
  );
}
