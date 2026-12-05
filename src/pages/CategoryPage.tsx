import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal, X, ChevronRight } from 'lucide-react';
import { useStore } from '@/context/StoreContext';
import { apiFetch } from '@/lib/api';
import { ProductCard } from '@/components/ProductCard';
import type { Product } from '@/types/store';

export function CategoryPage() {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { bootstrap } = useStore();

  const category = slug ? bootstrap?.categories.find((c) => c.slug === slug) : undefined;

  const [products, setProducts] = useState<Product[]>([]);
  const [facets, setFacets] = useState<{ brands: string[]; specs: Record<string, string[]> }>({
    brands: [],
    specs: {},
  });
  const [loading, setLoading] = useState(true);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const q = searchParams.get('q') ?? '';
  const subcategory = searchParams.get('sub') ?? '';
  const brand = searchParams.get('brand') ?? '';
  const spec = searchParams.get('spec') ?? '';
  const sort = searchParams.get('sort') ?? 'featured';
  const onSale = searchParams.get('onSale') === 'true';
  const inStock = searchParams.get('inStock') === 'true';

  const [localSearch, setLocalSearch] = useState(q);
  useEffect(() => {
    setLocalSearch(q);
  }, [q]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const qs = new URLSearchParams();
        if (slug) qs.set('category', slug);
        if (subcategory) qs.set('subcategory', subcategory);
        if (q) qs.set('q', q);
        if (brand) qs.set('brand', brand);
        if (spec) qs.set('spec', spec);
        if (sort) qs.set('sort', sort);
        if (onSale) qs.set('onSale', 'true');
        if (inStock) qs.set('inStock', 'true');

        const data = await apiFetch<{
          products: Product[];
          facets: { brands: string[]; specs: Record<string, string[]> };
        }>(`/api/store/products?${qs.toString()}`);

        if (active) {
          setProducts(data.products);
          setFacets(data.facets);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [slug, subcategory, q, brand, spec, sort, onSale, inStock]);

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (!value) next.delete(key);
    else next.set(key, value);
    setSearchParams(next);
  };

  const clearFilters = () => {
    setLocalSearch('');
    setSearchParams(new URLSearchParams());
  };

  const hasActiveFilters = Boolean(subcategory || q || brand || spec || onSale || inStock);

  const filterPanel = (
    <div className="space-y-6">
      {/* Search inside category */}
      <div>
        <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
          Buscar {category ? `en ${category.name}` : 'en tienda'}
        </label>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateParam('q', localSearch.trim());
          }}
          className="relative"
        >
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={localSearch}
            onChange={(e) => {
              setLocalSearch(e.target.value);
              if (e.target.value === '') updateParam('q', '');
            }}
            placeholder="Palabra clave..."
            className="w-full bg-[#F4F6F9] border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-sm outline-none focus:border-[#1D63FF]"
          />
        </form>
      </div>

      {/* Subcategories */}
      {category && category.subcategories.length > 0 && (
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
            Subcategorías
          </p>
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => updateParam('sub', '')}
              className={`w-full text-left px-3 py-2 rounded-xl text-sm font-medium transition cursor-pointer ${
                !subcategory
                  ? 'bg-[#0B1528] text-white'
                  : 'text-slate-700 hover:bg-[#F4F6F9]'
              }`}
            >
              Todas
            </button>
            {category.subcategories.map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => updateParam('sub', sub.slug)}
                className={`w-full text-left px-3 py-2 rounded-xl text-sm font-medium transition cursor-pointer ${
                  subcategory === sub.slug
                    ? 'bg-[#0B1528] text-white'
                    : 'text-slate-700 hover:bg-[#F4F6F9]'
                }`}
              >
                {sub.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Toggles */}
      <div className="space-y-2.5 pt-2 border-t border-slate-100">
        <label className="flex items-center gap-2.5 text-sm font-medium text-slate-800 cursor-pointer">
          <input
            type="checkbox"
            checked={onSale}
            onChange={(e) => updateParam('onSale', e.target.checked ? 'true' : '')}
            className="w-4 h-4 accent-[#1D63FF]"
          />
          Solo en oferta
        </label>
        <label className="flex items-center gap-2.5 text-sm font-medium text-slate-800 cursor-pointer">
          <input
            type="checkbox"
            checked={inStock}
            onChange={(e) => updateParam('inStock', e.target.checked ? 'true' : '')}
            className="w-4 h-4 accent-[#1D63FF]"
          />
          Solo con stock disponible
        </label>
      </div>

      {/* Brands */}
      {facets.brands.length > 0 && (
        <div className="pt-2 border-t border-slate-100">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Marca</p>
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => updateParam('brand', '')}
              className={`w-full text-left px-3 py-1.5 rounded-lg text-sm cursor-pointer ${
                !brand ? 'font-bold text-[#1D63FF] bg-blue-50' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              Todas las marcas
            </button>
            {facets.brands.map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => updateParam('brand', b)}
                className={`w-full text-left px-3 py-1.5 rounded-lg text-sm cursor-pointer ${
                  brand === b
                    ? 'font-bold text-[#1D63FF] bg-blue-50'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                {b}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Dynamic Technical Specs Filters */}
      {Object.entries(facets.specs).map(([specKey, values]) => (
        <div key={specKey} className="pt-2 border-t border-slate-100">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
            {specKey}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {values.map((val) => {
              const pair = `${specKey}:${val}`;
              const active = spec === pair;
              return (
                <button
                  key={val}
                  type="button"
                  onClick={() => updateParam('spec', active ? '' : pair)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition cursor-pointer ${
                    active
                      ? 'bg-[#0B1528] text-lime-400 border-[#0B1528]'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-[#1D63FF]'
                  }`}
                >
                  {val}
                </button>
              );
            })}
          </div>
        </div>
      ))}

      {hasActiveFilters && (
        <button
          type="button"
          onClick={clearFilters}
          className="w-full py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          Limpiar filtros
        </button>
      )}
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      {/* Breadcrumb */}
      <nav className="flex items-center gap-2 text-xs text-slate-500 mb-5">
        <Link to="/" className="hover:text-[#1D63FF]">
          Inicio
        </Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <span className="font-semibold text-slate-900">
          {category ? category.name : onSale ? 'Ofertas Especiales' : 'Catálogo'}
        </span>
      </nav>

      {/* Category Header */}
      <div className="rounded-2xl bg-[#0B1528] text-white p-4 md:p-5 mb-6 flex items-center justify-between gap-4 overflow-hidden relative">
        <div className="max-w-2xl z-10 min-w-0">
          <span className="inline-block px-2 py-0.5 rounded-full bg-lime-400 text-slate-950 text-[10px] font-extrabold uppercase tracking-wider mb-1.5">
            GAMERLAND CATÁLOGO
          </span>
          <h1 className="font-display font-bold text-xl md:text-2xl tracking-tight">
            {category ? category.name : onSale ? 'OFERTAS VIGENTES' : 'TODOS LOS PRODUCTOS'}
          </h1>
          <p className="text-slate-300 text-xs md:text-sm mt-1 line-clamp-2">
            {category
              ? category.description
              : q
              ? `Resultados de búsqueda para "${q}"`
              : 'Equipamiento de alto rendimiento, indumentaria e infraestructura para pádel.'}
          </p>
          {category && category.subcategories.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-3">
              {category.subcategories.map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => updateParam('sub', subcategory === sub.slug ? '' : sub.slug)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                    subcategory === sub.slug
                      ? 'bg-lime-400 text-slate-950'
                      : 'bg-white/10 text-white hover:bg-white/20'
                  }`}
                >
                  {sub.name}
                </button>
              ))}
            </div>
          )}
        </div>
        {category && (
          <img
            src={category.imageUrl}
            alt={category.name}
            className="w-20 h-20 md:w-24 md:h-24 rounded-xl object-cover border border-white/15 bg-white shrink-0"
          />
        )}
      </div>

      {/* Main Content + Sidebar */}
      <div className="flex flex-col lg:flex-row gap-8">
        {/* Desktop Filters */}
        <aside className="hidden lg:block w-64 shrink-0">
          <div className="sticky top-28 bg-white rounded-2xl border border-slate-200 p-5">
            <h2 className="font-display font-bold text-base text-[#0B1528] mb-4 flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-[#1D63FF]" />
              Filtros
            </h2>
            {filterPanel}
          </div>
        </aside>

        {/* Results Column */}
        <div className="flex-1 min-w-0">
          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6 pb-4 border-b border-slate-200">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(true)}
                className="lg:hidden inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-800 cursor-pointer"
              >
                <SlidersHorizontal className="w-4 h-4" />
                Filtros
              </button>
              <p className="text-sm text-slate-600">
                <span className="font-bold text-slate-900">{products.length}</span> producto
                {products.length === 1 ? '' : 's'} encontrado{products.length === 1 ? '' : 's'}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="sortSelect" className="text-xs font-semibold text-slate-500">
                Ordenar:
              </label>
              <select
                id="sortSelect"
                value={sort}
                onChange={(e) => updateParam('sort', e.target.value)}
                className="bg-[#F4F6F9] border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-[#1D63FF]"
              >
                <option value="featured">Destacados</option>
                <option value="price_asc">Menor precio</option>
                <option value="price_desc">Mayor precio</option>
                <option value="bestsellers">Más vendidos</option>
                <option value="newest">Más recientes</option>
              </select>
            </div>
          </div>

          {loading ? (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4 md:gap-6">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div key={n} className="h-80 rounded-2xl bg-slate-100 animate-pulse" />
              ))}
            </div>
          ) : products.length === 0 ? (
            <div className="bg-[#F4F6F9] rounded-3xl p-12 text-center">
              <p className="font-display font-bold text-lg text-slate-900 mb-2">
                No encontramos productos con esos criterios
              </p>
              <p className="text-sm text-slate-500 mb-6">
                Probá quitando alguno de los filtros o buscando otro término.
              </p>
              <button
                type="button"
                onClick={clearFilters}
                className="px-5 py-2.5 rounded-xl bg-[#0B1528] text-white text-sm font-bold hover:bg-[#1D63FF] transition cursor-pointer"
              >
                Ver todo el catálogo
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4 md:gap-6">
              {products.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Mobile Filters Drawer */}
      {mobileFiltersOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileFiltersOpen(false)}
          />
          <div className="relative z-10 w-80 max-w-full bg-white h-full p-5 overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100">
              <h3 className="font-display font-bold text-lg">Filtros</h3>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {filterPanel}
          </div>
        </div>
      )}
    </div>
  );
}
