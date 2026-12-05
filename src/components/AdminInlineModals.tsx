import React, { useState } from 'react';
import { X, Upload, ArrowUp, ArrowDown } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useStore } from '@/context/StoreContext';
import type { Banner, Category, HomeSection } from '@/types/store';

export function InlineSectionModal({
  section,
  allSections,
  onClose,
  onSaved,
}: {
  section: HomeSection;
  allSections: HomeSection[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { notify } = useStore();
  const [title, setTitle] = useState(section.title);
  const [subtitle, setSubtitle] = useState(section.subtitle);
  const [isActive, setIsActive] = useState(section.isActive);
  const [sortOrder, setSortOrder] = useState(section.sortOrder);
  const [maxItems, setMaxItems] = useState(section.maxItems);
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch(`/api/admin/sections/${section.sectionKey}`, {
        method: 'PUT',
        body: JSON.stringify({ title, subtitle, isActive, sortOrder, maxItems }),
      });
      notify('success', 'Sección actualizada.');
      onSaved();
      onClose();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Error al guardar');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden">
        <div className="px-5 py-4 bg-[#0B1528] text-white flex items-center justify-between">
          <h3 className="font-display font-bold">Editar Sección: {section.sectionKey}</h3>
          <button type="button" onClick={onClose} className="p-1 hover:bg-white/10 rounded-lg cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>
        <form onSubmit={handleSave} className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Título</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-sm"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Subtítulo</label>
            <input
              type="text"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                Orden de aparición
              </label>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min={1}
                  max={allSections.length + 5}
                  value={sortOrder}
                  onChange={(e) => setSortOrder(Number(e.target.value))}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setSortOrder((s) => Math.max(1, s - 1))}
                  className="p-2 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  <ArrowUp className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setSortOrder((s) => s + 1)}
                  className="p-2 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  <ArrowDown className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                Máximo de ítems
              </label>
              <input
                type="number"
                min={1}
                max={24}
                value={maxItems}
                onChange={(e) => setMaxItems(Number(e.target.value))}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
              />
            </div>
          </div>
          <label className="flex items-center gap-2.5 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="w-4 h-4 accent-[#1D63FF]"
            />
            <span className="text-sm font-semibold text-slate-800">
              Mostrar esta sección en la pantalla principal
            </span>
          </label>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-[#0B1528] hover:bg-[#1D63FF] text-white text-sm font-bold cursor-pointer"
            >
              {saving ? 'Guardando...' : 'Guardar Cambios'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function InlineCategoryModal({
  category,
  onClose,
  onSaved,
}: {
  category: Category;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { notify } = useStore();
  const [name, setName] = useState(category.name);
  const [description, setDescription] = useState(category.description);
  const [imageUrl, setImageUrl] = useState(category.imageUrl);
  const [sortOrder, setSortOrder] = useState(category.sortOrder);
  const [isFeatured, setIsFeatured] = useState(category.isFeatured);
  const [isActive, setIsActive] = useState(category.isActive);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleUpload = async (file: File) => {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('image', file);
      const res = await apiFetch<{ url: string }>('/api/admin/upload', { method: 'POST', body: fd });
      setImageUrl(res.url);
      notify('success', 'Imagen subida.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Error subiendo imagen');
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch(`/api/admin/categories/${category.id}`, {
        method: 'PUT',
        body: JSON.stringify({ name, description, imageUrl, sortOrder, isFeatured, isActive }),
      });
      notify('success', 'Categoría actualizada.');
      onSaved();
      onClose();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Error al guardar');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden">
        <div className="px-5 py-4 bg-[#0B1528] text-white flex items-center justify-between">
          <h3 className="font-display font-bold">Editar Categoría</h3>
          <button type="button" onClick={onClose} className="p-1 hover:bg-white/10 rounded-lg cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>
        <form onSubmit={handleSave} className="p-5 space-y-4">
          <div className="flex items-center gap-4">
            <img src={imageUrl} alt={name} className="w-20 h-20 rounded-xl object-cover bg-[#F4F6F9] border" />
            <div className="flex-1">
              <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-800 cursor-pointer">
                <Upload className="w-4 h-4" />
                {uploading ? 'Subiendo...' : 'Cambiar imagen'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => e.target.files?.[0] && handleUpload(e.target.files[0])}
                />
              </label>
              <input
                type="text"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="URL de imagen"
                className="mt-2 w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Nombre</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-sm"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Descripción</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3 items-center">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Orden</label>
              <input
                type="number"
                value={sortOrder}
                onChange={(e) => setSortOrder(Number(e.target.value))}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div className="space-y-2 pt-4">
              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={isFeatured}
                  onChange={(e) => setIsFeatured(e.target.checked)}
                  className="accent-[#1D63FF]"
                />
                Destacar en portada
              </label>
              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="accent-[#1D63FF]"
                />
                Categoría visible
              </label>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-[#0B1528] hover:bg-[#1D63FF] text-white text-sm font-bold cursor-pointer"
            >
              {saving ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function InlineBannerModal({
  banner,
  onClose,
  onSaved,
}: {
  banner: Banner;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { notify } = useStore();
  const [title, setTitle] = useState(banner.title);
  const [subtitle, setSubtitle] = useState(banner.subtitle);
  const [badgeText, setBadgeText] = useState(banner.badgeText);
  const [buttonText, setButtonText] = useState(banner.buttonText);
  const [targetUrl, setTargetUrl] = useState(banner.targetUrl);
  const [imageUrl, setImageUrl] = useState(banner.imageUrl);
  const [sortOrder, setSortOrder] = useState(banner.sortOrder);
  const [isActive, setIsActive] = useState(banner.isActive);
  const [saving, setSaving] = useState(false);

  const handleUpload = async (file: File) => {
    const fd = new FormData();
    fd.append('image', file);
    try {
      const res = await apiFetch<{ url: string }>('/api/admin/upload', { method: 'POST', body: fd });
      setImageUrl(res.url);
      notify('success', 'Imagen de banner subida.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch(`/api/admin/banners/${banner.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          title,
          subtitle,
          badgeText,
          buttonText,
          targetUrl,
          imageUrl,
          sortOrder,
          isActive,
        }),
      });
      notify('success', 'Banner actualizado.');
      onSaved();
      onClose();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden max-h-[90vh] overflow-y-auto">
        <div className="px-5 py-4 bg-[#0B1528] text-white flex items-center justify-between">
          <h3 className="font-display font-bold">Editar Banner Principal</h3>
          <button type="button" onClick={onClose} className="p-1 hover:bg-white/10 rounded-lg cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>
        <form onSubmit={handleSave} className="p-5 space-y-3.5">
          <div>
            <img src={imageUrl} alt={title} className="w-full h-32 object-cover rounded-xl mb-2 bg-slate-900" />
            <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold cursor-pointer">
              <Upload className="w-4 h-4" />
              Subir nueva imagen
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => e.target.files?.[0] && handleUpload(e.target.files[0])}
              />
            </label>
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Etiqueta superior</label>
            <input
              type="text"
              value={badgeText}
              onChange={(e) => setBadgeText(e.target.value)}
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Título</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Subtítulo</label>
            <textarea
              rows={2}
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Texto del botón</label>
              <input
                type="text"
                value={buttonText}
                onChange={(e) => setButtonText(e.target.value)}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Enlace destino</label>
              <input
                type="text"
                value={targetUrl}
                onChange={(e) => setTargetUrl(e.target.value)}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
                required
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 items-center">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Orden</label>
              <input
                type="number"
                value={sortOrder}
                onChange={(e) => setSortOrder(Number(e.target.value))}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <label className="flex items-center gap-2 text-sm font-semibold pt-4 cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="accent-[#1D63FF]"
              />
              Banner activo
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-[#0B1528] hover:bg-[#1D63FF] text-white text-sm font-bold cursor-pointer"
            >
              {saving ? 'Guardando...' : 'Guardar Banner'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
