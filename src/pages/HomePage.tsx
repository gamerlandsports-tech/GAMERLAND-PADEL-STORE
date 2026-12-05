import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Pencil,
  EyeOff,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { useStore } from '@/context/StoreContext';
import { apiFetch } from '@/lib/api';
import { ProductCard } from '@/components/ProductCard';
import {
  InlineBannerModal,
  InlineCategoryModal,
  InlineSectionModal,
} from '@/components/AdminInlineModals';
import type { Banner, Category, HomeSection, Product } from '@/types/store';

interface HomeData {
  featured: Product[];
  offers: Product[];
  best_sellers: Product[];
  new_arrivals: Product[];
  recommended: Product[];
}

export function HomePage() {
  const { bootstrap, refreshBootstrap, isAdminOverlayVisible } = useStore();
  const navigate = useNavigate();
  const [homeData, setHomeData] = useState<HomeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeSlide, setActiveSlide] = useState(0);

  // Live editing modals (Admin only)
  const [editingSection, setEditingSection] = useState<HomeSection | null>(null);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [editingBanner, setEditingBanner] = useState<Banner | null>(null);

  const loadHome = useCallback(async () => {
    try {
      const data = await apiFetch<HomeData>('/api/store/home');
      setHomeData(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHome();
  }, [loadHome]);

  const banners = bootstrap?.banners ?? [];
  useEffect(() => {
    if (banners.length <= 1) return;
    const timer = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % banners.length);
    }, 6500);
    return () => clearInterval(timer);
  }, [banners.length]);

  const sections = bootstrap?.homeSections ?? [];
  const categories = bootstrap?.categories ?? [];

  const handleSaved = async () => {
    await Promise.all([refreshBootstrap(), loadHome()]);
  };

  const renderSectionEditButton = (sec: HomeSection) => {
    if (!isAdminOverlayVisible) return null;
    return (
      <button
        type="button"
        onClick={() => setEditingSection(sec)}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#0B1528] text-lime-400 text-xs font-bold shadow hover:bg-[#1D63FF] hover:text-white transition cursor-pointer"
      >
        <Pencil className="w-3.5 h-3.5" />
        Editar bloque
      </button>
    );
  };

  const renderProductSection = (
    sec: HomeSection,
    products: Product[],
    accentBadge?: string,
    seeAllLink?: string
  ) => {
    const sliced = products.slice(0, sec.maxItems || 8);
    if (!sec.isActive && !isAdminOverlayVisible) return null;
    if (sliced.length === 0 && !isAdminOverlayVisible) return null;

    return (
      <section
        key={sec.sectionKey}
        className={`max-w-7xl mx-auto px-4 py-10 md:py-12 ${
          !sec.isActive ? 'opacity-55 border-2 border-dashed border-amber-400 rounded-3xl my-4' : ''
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-7">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              {accentBadge && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-lime-400 text-slate-950 text-[11px] font-extrabold uppercase tracking-wider">
                  <Sparkles className="w-3 h-3" />
                  {accentBadge}
                </span>
              )}
              {!sec.isActive && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-xs font-bold">
                  <EyeOff className="w-3 h-3" />
                  Oculto para visitantes
                </span>
              )}
            </div>
            <h2 className="font-display font-bold text-2xl md:text-3xl text-[#0B1528] mt-1.5">
              {sec.title}
            </h2>
            <p className="text-sm text-slate-500 mt-1">{sec.subtitle}</p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {renderSectionEditButton(sec)}
            {seeAllLink && (
              <Link
                to={seeAllLink}
                className="inline-flex items-center gap-1.5 text-sm font-bold text-[#1D63FF] hover:text-[#0B1528] transition"
              >
                Ver todo
                <ArrowRight className="w-4 h-4" />
              </Link>
            )}
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-6">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-80 rounded-2xl bg-slate-100 animate-pulse" />
            ))}
          </div>
        ) : sliced.length === 0 ? (
          <div className="p-8 rounded-2xl bg-[#F4F6F9] text-center text-sm text-slate-500">
            No hay productos asignados a esta sección todavía. Configuralos desde el{' '}
            <Link to="/admin" className="font-bold text-[#1D63FF] underline">
              Panel de Administración
            </Link>
            .
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
            {sliced.map((p) => (
              <ProductCard
                key={p.id}
                product={p}
                onAdminEdit={() => navigate(`/admin?tab=products&edit=${p.id}`)}
              />
            ))}
          </div>
        )}
      </section>
    );
  };

  return (
    <div className="pb-10">
      {sections.map((sec) => {
        if (sec.sectionKey === 'hero') {
          if (!sec.isActive && !isAdminOverlayVisible) return null;
          const currentBanner = banners[activeSlide] ?? banners[0];
          return (
            <section key="hero" className="relative bg-[#0B1528] overflow-hidden">
              {isAdminOverlayVisible && currentBanner && (
                <div className="absolute top-4 right-4 z-30 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingBanner(currentBanner)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-lime-400 text-slate-950 text-xs font-extrabold shadow-lg cursor-pointer hover:bg-lime-300"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Editar Banner Actual
                  </button>
                  {renderSectionEditButton(sec)}
                </div>
              )}

              {currentBanner ? (
                <div className="relative max-w-7xl mx-auto min-h-[420px] md:min-h-[520px] flex items-center">
                  {/* Background Hero Image */}
                  <img
                    src={currentBanner.imageUrl}
                    alt={currentBanner.title}
                    className="absolute inset-0 w-full h-full object-cover object-center opacity-85"
                  />
                  <div className="absolute inset-0 bg-gradient-to-r from-[#060D1A] via-[#0B1528]/85 to-transparent" />

                  <div className="relative z-10 px-4 sm:px-8 md:px-16 py-14 md:py-20 max-w-2xl">
                    {currentBanner.badgeText && (
                      <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-lime-400/15 border border-lime-400/40 text-lime-300 text-xs font-bold tracking-widest uppercase mb-4">
                        <span className="w-1.5 h-1.5 rounded-full bg-lime-400" />
                        {currentBanner.badgeText}
                      </span>
                    )}
                    <h1 className="font-display font-bold text-3xl sm:text-5xl lg:text-6xl text-white tracking-tight leading-[1.06]">
                      {currentBanner.title}
                    </h1>
                    <p className="mt-4 text-sm sm:text-lg text-slate-300 leading-relaxed max-w-xl">
                      {currentBanner.subtitle}
                    </p>
                    <div className="mt-7 flex flex-wrap items-center gap-3">
                      <Link
                        to={currentBanner.targetUrl}
                        className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-lime-400 hover:bg-lime-300 text-slate-950 font-bold text-sm shadow-lg shadow-lime-400/20 transition"
                      >
                        {currentBanner.buttonText}
                        <ArrowRight className="w-4 h-4" />
                      </Link>
                      <Link
                        to="/buscar?onSale=true"
                        className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/20 font-semibold text-sm backdrop-blur-xs transition"
                      >
                        Ver Ofertas
                      </Link>
                    </div>
                  </div>

                  {/* Carousel Controls */}
                  {banners.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setActiveSlide((prev) => (prev - 1 + banners.length) % banners.length)
                        }
                        className="hidden md:flex absolute left-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-white/10 hover:bg-white/25 text-white items-center justify-center backdrop-blur-xs cursor-pointer transition"
                        aria-label="Banner anterior"
                      >
                        <ChevronLeft className="w-5 h-5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveSlide((prev) => (prev + 1) % banners.length)}
                        className="hidden md:flex absolute right-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-white/10 hover:bg-white/25 text-white items-center justify-center backdrop-blur-xs cursor-pointer transition"
                        aria-label="Banner siguiente"
                      >
                        <ChevronRight className="w-5 h-5" />
                      </button>
                      <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2">
                        {banners.map((b, idx) => (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => setActiveSlide(idx)}
                            className={`h-2 rounded-full transition-all cursor-pointer ${
                              idx === activeSlide ? 'w-8 bg-lime-400' : 'w-2 bg-white/40'
                            }`}
                            aria-label={`Slide ${idx + 1}`}
                          />
                        ))}
                      </div>
                    </>
                  )}
                </div>
              ) : null}
            </section>
          );
        }

        if (sec.sectionKey === 'categories') {
          if (!sec.isActive && !isAdminOverlayVisible) return null;
          return (
            <section key="categories" className="max-w-7xl mx-auto px-4 pt-12 pb-6">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-7">
                <div>
                  <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#1D63FF]">
                    EXPLORAR POR DISCIPLINA
                  </span>
                  <h2 className="font-display font-bold text-2xl md:text-3xl text-[#0B1528] mt-1">
                    {sec.title}
                  </h2>
                  <p className="text-sm text-slate-500 mt-1">{sec.subtitle}</p>
                </div>
                <div className="flex items-center gap-2">
                  {renderSectionEditButton(sec)}
                  {isAdminOverlayVisible && (
                    <Link
                      to="/admin?tab=categories"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-100 text-slate-800 text-xs font-bold hover:bg-slate-200"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      Gestionar Categorías
                    </Link>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 md:gap-5">
                {categories.map((cat) => (
                  <div
                    key={cat.id}
                    className="group relative rounded-2xl bg-[#F4F6F9] border border-slate-200/70 hover:border-[#1D63FF] overflow-hidden transition-all duration-300 hover:shadow-lg"
                  >
                    {isAdminOverlayVisible && (
                      <button
                        type="button"
                        onClick={() => setEditingCategory(cat)}
                        className="absolute top-2.5 right-2.5 z-20 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#0B1528] text-lime-400 text-[11px] font-bold shadow cursor-pointer hover:bg-[#1D63FF] hover:text-white"
                      >
                        <Pencil className="w-3 h-3" />
                        Editar
                      </button>
                    )}
                    <Link to={`/categoria/${cat.slug}`} className="block">
                      <div className="aspect-[4/3] overflow-hidden bg-[#F4F6F9]">
                        <img
                          src={cat.imageUrl}
                          alt={cat.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          loading="lazy"
                        />
                      </div>
                      <div className="p-3.5 bg-white flex items-center justify-between gap-2 border-t border-slate-100">
                        <div className="min-w-0">
                          <h3 className="font-display font-bold text-xs sm:text-sm text-[#0B1528] tracking-wide truncate group-hover:text-[#1D63FF] transition-colors">
                            {cat.name}
                          </h3>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            {cat.productCount ?? 0} producto{(cat.productCount ?? 0) === 1 ? '' : 's'}
                          </p>
                        </div>
                        <span className="w-7 h-7 rounded-full bg-[#F4F6F9] group-hover:bg-[#0B1528] group-hover:text-lime-400 flex items-center justify-center shrink-0 transition-colors">
                          <ArrowRight className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </Link>
                  </div>
                ))}
              </div>
            </section>
          );
        }

        if (sec.sectionKey === 'featured') {
          return renderProductSection(sec, homeData?.featured ?? [], 'Selección Pro', '/buscar');
        }
        if (sec.sectionKey === 'offers') {
          return renderProductSection(
            sec,
            homeData?.offers ?? [],
            'Oportunidades',
            '/buscar?onSale=true'
          );
        }
        if (sec.sectionKey === 'best_sellers') {
          return renderProductSection(
            sec,
            homeData?.best_sellers ?? [],
            'Top Ranking',
            '/buscar?sort=bestsellers'
          );
        }
        if (sec.sectionKey === 'new_arrivals') {
          return renderProductSection(
            sec,
            homeData?.new_arrivals ?? [],
            'Novedades',
            '/buscar?sort=newest'
          );
        }
        if (sec.sectionKey === 'recommended') {
          return renderProductSection(sec, homeData?.recommended ?? [], 'Recomendados');
        }
        return null;
      })}

      {/* Live Inline Modals */}
      {editingSection && (
        <InlineSectionModal
          section={editingSection}
          allSections={sections}
          onClose={() => setEditingSection(null)}
          onSaved={handleSaved}
        />
      )}
      {editingCategory && (
        <InlineCategoryModal
          category={editingCategory}
          onClose={() => setEditingCategory(null)}
          onSaved={handleSaved}
        />
      )}
      {editingBanner && (
        <InlineBannerModal
          banner={editingBanner}
          onClose={() => setEditingBanner(null)}
          onSaved={handleSaved}
        />
      )}
    </div>
  );
}
