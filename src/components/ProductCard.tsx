import { Link } from 'react-router-dom';
import { ShoppingCart, Eye, Pencil, Sparkles } from 'lucide-react';
import { formatCurrency } from '@/lib/api';
import { useStore } from '@/context/StoreContext';
import type { Product } from '@/types/store';

interface ProductCardProps {
  product: Product;
  onAdminEdit?: (product: Product) => void;
}

export function ProductCard({ product, onAdminEdit }: ProductCardProps) {
  const { addToCart, isAdminOverlayVisible } = useStore();
  const mainImage = product.images[0] || '/images/cat-paletas.jpg';
  const outOfStock = product.stock <= 0;

  return (
    <div className="group relative bg-white rounded-2xl border border-slate-200/80 hover:border-[#1D63FF]/40 shadow-xs hover:shadow-xl hover:shadow-slate-900/5 transition-all duration-300 flex flex-col overflow-hidden">
      {/* Admin Live Edit Pencil */}
      {isAdminOverlayVisible && onAdminEdit && (
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            onAdminEdit(product);
          }}
          className="absolute top-3 right-3 z-20 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#0B1528] text-lime-400 text-xs font-semibold shadow-md hover:bg-[#1D63FF] hover:text-white transition cursor-pointer"
          title="Editar producto"
        >
          <Pencil className="w-3 h-3" />
          Editar
        </button>
      )}

      {/* Image Container */}
      <Link
        to={`/producto/${product.slug}`}
        className="relative aspect-square bg-[#F4F6F9] overflow-hidden block"
      >
        <img
          src={mainImage}
          alt={product.name}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          loading="lazy"
        />

        {/* Badges */}
        <div className="absolute top-3 left-3 flex flex-col gap-1.5">
          {product.hasOffer && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-lime-400 text-slate-950 text-[11px] font-extrabold tracking-wide shadow-sm">
              <Sparkles className="w-3 h-3" />
              OFERTA -{product.discountPercent}%
            </span>
          )}
          {outOfStock && (
            <span className="inline-flex px-2.5 py-1 rounded-full bg-slate-900/85 text-white text-[11px] font-bold">
              SIN STOCK
            </span>
          )}
          {!outOfStock && product.stock <= 3 && (
            <span className="inline-flex px-2.5 py-1 rounded-full bg-amber-400/95 text-slate-950 text-[10px] font-bold">
              Últimas {product.stock} u.
            </span>
          )}
        </div>
      </Link>

      {/* Content */}
      <div className="p-4 flex-1 flex flex-col">
        <div className="flex items-center justify-between gap-2 mb-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#1D63FF]">
            {product.brand}
          </span>
          {product.subcategoryName && (
            <span className="text-[11px] text-slate-400 truncate">{product.subcategoryName}</span>
          )}
        </div>

        <Link to={`/producto/${product.slug}`} className="block mb-2">
          <h3 className="font-display font-semibold text-sm md:text-base text-[#0B1528] group-hover:text-[#1D63FF] transition-colors line-clamp-2 leading-snug">
            {product.name}
          </h3>
        </Link>

        <p className="text-xs text-slate-500 line-clamp-2 mb-4 flex-1">
          {product.shortDescription || product.description || ''}
        </p>

        {/* Pricing */}
        <div className="mb-3">
          {product.hasOffer ? (
            <div className="flex items-baseline gap-2 flex-wrap">
              <span className="font-display font-bold text-lg md:text-xl text-[#0B1528]">
                {formatCurrency(product.effectivePrice)}
              </span>
              <span className="text-xs text-slate-400 line-through">
                {formatCurrency(product.price)}
              </span>
            </div>
          ) : (
            <span className="font-display font-bold text-lg md:text-xl text-[#0B1528]">
              {formatCurrency(product.effectivePrice)}
            </span>
          )}
          {(() => {
            const unitVariant = product.variants.find(
              (v) =>
                v.effectivePrice != null &&
                v.effectivePrice !== product.effectivePrice &&
                v.stock > 0
            );
            if (!unitVariant) return null;
            return (
              <p className="text-[11px] font-semibold text-[#1D63FF] mt-0.5">
                {unitVariant.label}: {formatCurrency(unitVariant.effectivePrice!)}
              </p>
            );
          })()}
        </div>

        {/* Actions */}
        <div className="grid grid-cols-5 gap-2 pt-2 border-t border-slate-100">
          <Link
            to={`/producto/${product.slug}`}
            className="col-span-2 inline-flex items-center justify-center gap-1 py-2 px-2 rounded-xl border border-slate-200 hover:border-[#0B1528] text-slate-700 hover:text-[#0B1528] text-xs font-semibold transition"
          >
            <Eye className="w-3.5 h-3.5" />
            Detalles
          </Link>
          <button
            type="button"
            disabled={outOfStock}
            onClick={() => addToCart(product, 1)}
            className={`col-span-3 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold transition cursor-pointer ${
              outOfStock
                ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                : 'bg-[#0B1528] hover:bg-[#1D63FF] text-white shadow-xs'
            }`}
          >
            <ShoppingCart className="w-3.5 h-3.5 text-lime-400" />
            {outOfStock ? 'Agotado' : 'Agregar'}
          </button>
        </div>
      </div>
    </div>
  );
}
