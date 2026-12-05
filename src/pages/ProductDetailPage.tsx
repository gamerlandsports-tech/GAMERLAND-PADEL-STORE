import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ChevronRight,
  Minus,
  Plus,
  ShoppingCart,
  ZoomIn,
  X,
  CheckCircle2,
  ShieldCheck,
  Package,
  Sparkles,
} from 'lucide-react';
import { apiFetch, formatCurrency } from '@/lib/api';
import { useStore } from '@/context/StoreContext';
import { ProductCard } from '@/components/ProductCard';
import type { Product } from '@/types/store';

export function ProductDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const { addToCart, setIsCartOpen } = useStore();

  const [product, setProduct] = useState<Product | null>(null);
  const [related, setRelated] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedImage, setSelectedImage] = useState(0);
  const [selectedVariant, setSelectedVariant] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [zoomOpen, setZoomOpen] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const data = await apiFetch<{ product: Product; related: Product[] }>(
          `/api/store/products/${slug}`
        );
        if (active) {
          setProduct(data.product);
          setRelated(data.related);
          setSelectedImage(0);
          setQuantity(1);
          setSelectedVariant(data.product.variants[0]?.label ?? '');
        }
      } catch {
        if (active) setProduct(null);
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [slug]);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-12 grid grid-cols-1 lg:grid-cols-2 gap-10">
        <div className="aspect-square rounded-3xl bg-slate-100 animate-pulse" />
        <div className="space-y-4">
          <div className="h-8 bg-slate-100 rounded-xl w-2/3 animate-pulse" />
          <div className="h-12 bg-slate-100 rounded-xl w-1/3 animate-pulse" />
          <div className="h-32 bg-slate-100 rounded-xl animate-pulse" />
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center">
        <h1 className="font-display font-bold text-2xl text-slate-900 mb-2">
          Producto no encontrado
        </h1>
        <p className="text-slate-500 mb-6">El artículo que buscás no está disponible o fue retirado.</p>
        <Link
          to="/"
          className="inline-flex px-5 py-2.5 rounded-xl bg-[#0B1528] text-white text-sm font-bold"
        >
          Volver a la tienda
        </Link>
      </div>
    );
  }

  const images = product.images.length > 0 ? product.images : ['/images/cat-paletas.jpg'];
  const activeVariantObj = product.variants.find((v) => v.label === selectedVariant);
  const availableStock = activeVariantObj
    ? Math.min(product.stock, activeVariantObj.stock)
    : product.stock;
  const displayPrice = activeVariantObj?.basePrice ?? product.price;
  const displayEffectivePrice = activeVariantObj?.effectivePrice ?? product.effectivePrice;
  const displayHasOffer = displayEffectivePrice < displayPrice;

  const handleAddToCart = () => {
    const ok = addToCart(product, quantity, selectedVariant);
    if (ok) {
      setIsCartOpen(true);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      {/* Breadcrumb */}
      <nav className="flex items-center flex-wrap gap-2 text-xs text-slate-500 mb-6">
        <Link to="/" className="hover:text-[#1D63FF]">
          Inicio
        </Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <Link to={`/categoria/${product.categorySlug}`} className="hover:text-[#1D63FF]">
          {product.categoryName}
        </Link>
        {product.subcategoryName && (
          <>
            <ChevronRight className="w-3.5 h-3.5" />
            <Link
              to={`/categoria/${product.categorySlug}?sub=${product.subcategorySlug}`}
              className="hover:text-[#1D63FF]"
            >
              {product.subcategoryName}
            </Link>
          </>
        )}
        <ChevronRight className="w-3.5 h-3.5" />
        <span className="font-semibold text-slate-900 truncate">{product.name}</span>
      </nav>

      {/* Main Product Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
        {/* Gallery */}
        <div className="lg:col-span-6 space-y-4">
          <div className="relative aspect-square rounded-3xl bg-[#F4F6F9] border border-slate-200 overflow-hidden group">
            <img
              src={images[selectedImage]}
              alt={product.name}
              onClick={() => setZoomOpen(true)}
              className="w-full h-full object-cover cursor-zoom-in group-hover:scale-105 transition-transform duration-500"
            />
            {product.hasOffer && (
              <span className="absolute top-4 left-4 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-lime-400 text-slate-950 text-xs font-extrabold shadow">
                <Sparkles className="w-3.5 h-3.5" />
                OFERTA -{product.discountPercent}%
              </span>
            )}
            <button
              type="button"
              onClick={() => setZoomOpen(true)}
              className="absolute bottom-4 right-4 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/90 hover:bg-white text-slate-900 text-xs font-bold shadow-md backdrop-blur-xs cursor-pointer transition"
            >
              <ZoomIn className="w-4 h-4 text-[#1D63FF]" />
              Ampliar imagen
            </button>
          </div>

          {images.length > 1 && (
            <div className="flex gap-3 overflow-x-auto pb-1">
              {images.map((img, idx) => (
                <button
                  key={`${img}-${idx}`}
                  type="button"
                  onClick={() => setSelectedImage(idx)}
                  className={`w-20 h-20 rounded-2xl overflow-hidden bg-[#F4F6F9] border-2 shrink-0 cursor-pointer transition ${
                    selectedImage === idx ? 'border-[#1D63FF]' : 'border-transparent opacity-70 hover:opacity-100'
                  }`}
                >
                  <img src={img} alt="" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Info & Purchase Box */}
        <div className="lg:col-span-6 flex flex-col">
          <div className="flex items-center gap-3 mb-2">
            <span className="px-3 py-1 rounded-full bg-[#0B1528] text-white text-xs font-bold uppercase tracking-wider">
              {product.brand}
            </span>
            {product.sku && <span className="text-xs text-slate-400">SKU: {product.sku}</span>}
          </div>

          <h1 className="font-display font-bold text-2xl sm:text-3xl lg:text-4xl text-[#0B1528] leading-tight">
            {product.name}
          </h1>

          {(product.shortDescription || product.description) && (
            <p className="text-slate-600 text-sm sm:text-base mt-3 leading-relaxed">
              {product.shortDescription || product.description}
            </p>
          )}

          {/* Price Block */}
          <div className="mt-6 p-5 rounded-2xl bg-[#F4F6F9] border border-slate-200/80">
            {displayHasOffer ? (
              <div>
                <div className="flex items-center gap-2.5 mb-1">
                  <span className="text-sm text-slate-400 line-through font-medium">
                    {formatCurrency(displayPrice)}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-lime-400 text-slate-950 text-xs font-extrabold">
                    AHORRÁS {formatCurrency(displayPrice - displayEffectivePrice)}
                  </span>
                </div>
                <p className="font-display font-bold text-3xl sm:text-4xl text-[#0B1528]">
                  {formatCurrency(displayEffectivePrice)}
                </p>
                {product.activePromotionName && (
                  <p className="text-xs font-semibold text-[#1D63FF] mt-1">
                    Promoción aplicada: {product.activePromotionName}
                  </p>
                )}
              </div>
            ) : (
              <p className="font-display font-bold text-3xl sm:text-4xl text-[#0B1528]">
                {formatCurrency(displayEffectivePrice)}
              </p>
            )}

            <div className="mt-3 flex items-center gap-2 text-xs font-semibold">
              {availableStock > 0 ? (
                <span className="inline-flex items-center gap-1.5 text-emerald-700">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  Stock disponible: {availableStock} unidad{availableStock === 1 ? '' : 'es'}
                </span>
              ) : (
                <span className="text-rose-600 font-bold">Sin stock disponible en este momento</span>
              )}
            </div>
          </div>

          {/* Variants */}
          {product.variants.length > 0 && (
            <div className="mt-6">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5">
                Seleccionar {product.variants[0]?.type || 'Opción'}
              </label>
              <div className="flex flex-wrap gap-2.5">
                {product.variants.map((v) => {
                  const active = selectedVariant === v.label;
                  const disabled = v.stock <= 0;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => {
                        setSelectedVariant(v.label);
                        setQuantity(1);
                      }}
                      className={`px-4 py-2.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                        disabled
                          ? 'bg-slate-100 text-slate-400 border-slate-200 line-through cursor-not-allowed'
                          : active
                          ? 'bg-[#0B1528] text-lime-400 border-[#0B1528] shadow-sm'
                          : 'bg-white text-slate-800 border-slate-300 hover:border-[#1D63FF]'
                      }`}
                    >
                      {v.label}
                      {v.effectivePrice != null && v.effectivePrice !== product.effectivePrice
                        ? ` · ${formatCurrency(v.effectivePrice)}`
                        : ''}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quantity + Add to Cart */}
          <div className="mt-6 flex flex-col sm:flex-row gap-3">
            <div className="inline-flex items-center justify-between border border-slate-300 rounded-xl px-2 py-1.5 bg-white sm:w-36">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="p-2 text-slate-600 hover:text-slate-900 cursor-pointer"
                aria-label="Restar cantidad"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="font-display font-bold text-base">{quantity}</span>
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(Math.max(1, availableStock), q + 1))}
                className="p-2 text-slate-600 hover:text-slate-900 cursor-pointer"
                aria-label="Sumar cantidad"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              disabled={availableStock <= 0}
              onClick={handleAddToCart}
              className={`flex-1 py-4 px-6 rounded-xl font-display font-bold text-sm sm:text-base inline-flex items-center justify-center gap-2.5 transition cursor-pointer ${
                availableStock <= 0
                  ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                  : 'bg-[#0B1528] hover:bg-[#1D63FF] text-white shadow-lg shadow-slate-900/15'
              }`}
            >
              <ShoppingCart className="w-5 h-5 text-lime-400" />
              {availableStock <= 0 ? 'SIN STOCK DISPONIBLE' : 'AGREGAR AL CARRITO'}
            </button>
          </div>

          {/* Guarantees */}
          <div className="mt-6 grid grid-cols-2 gap-3 pt-6 border-t border-slate-200 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#1D63FF] shrink-0" />
              <span>Garantía oficial y calidad certificada</span>
            </div>
            <div className="flex items-center gap-2">
              <Package className="w-4 h-4 text-[#1D63FF] shrink-0" />
              <span>Despacho seguro a todo el país</span>
            </div>
          </div>

          {/* Description & Specs */}
          <div className="mt-8 space-y-6">
            {(product.description || product.shortDescription) && (
              <div>
                <h2 className="font-display font-bold text-lg text-[#0B1528] mb-2">
                  Descripción completa
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                  {product.description || product.shortDescription}
                </p>
              </div>
            )}

            {Object.keys(product.specs).length > 0 && (
              <div>
                <h2 className="font-display font-bold text-lg text-[#0B1528] mb-3">
                  Especificaciones técnicas
                </h2>
                <div className="rounded-2xl border border-slate-200 overflow-hidden divide-y divide-slate-200">
                  {Object.entries(product.specs).map(([k, v]) => (
                    <div key={k} className="grid grid-cols-2 px-4 py-2.5 text-sm">
                      <span className="font-semibold text-slate-500">{k}</span>
                      <span className="font-bold text-slate-900">{v}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Related Products */}
      {related.length > 0 && (
        <section className="mt-16 pt-12 border-t border-slate-200">
          <h2 className="font-display font-bold text-2xl text-[#0B1528] mb-6">
            Productos relacionados
          </h2>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
            {related.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}

      {/* Zoom Lightbox */}
      {zoomOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setZoomOpen(false)}
        >
          <button
            type="button"
            onClick={() => setZoomOpen(false)}
            className="absolute top-5 right-5 p-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
          >
            <X className="w-6 h-6" />
          </button>
          <img
            src={images[selectedImage]}
            alt={product.name}
            onClick={(e) => e.stopPropagation()}
            className="max-w-4xl max-h-[85vh] w-auto rounded-2xl bg-white object-contain shadow-2xl"
          />
        </div>
      )}
    </div>
  );
}
