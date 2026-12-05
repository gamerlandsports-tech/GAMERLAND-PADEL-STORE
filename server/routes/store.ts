import { Router } from 'express';
import { z } from 'zod';
import { dbAll, dbGet, dbRun, withDbTransaction } from '../db.js';
import { getUserPriceAdjustment, requireAuth } from '../auth.js';
import {
  computeProductDTO,
  getActivePromotions,
  type ProductDTO,
  type ProductVariant,
} from '../utils/pricing.js';

export const storeRouter = Router();

const BASE_PRODUCT_SELECT = `
  SELECT p.*, c.slug as category_slug, c.name as category_name,
         s.slug as subcategory_slug, s.name as subcategory_name
  FROM products p
  JOIN categories c ON p.category_id = c.id
  LEFT JOIN subcategories s ON p.subcategory_id = s.id
`;

storeRouter.get('/bootstrap', async (_req, res) => {
  const settingsRows = await dbAll<{ key: string; value: string }>(
    "SELECT key, value FROM store_settings WHERE key != 'jwt_secret'"
  );
  const settings: Record<string, string> = {};
  for (const r of settingsRows) settings[String(r.key)] = String(r.value);

  const bannersRaw = await dbAll('SELECT * FROM banners WHERE is_active = 1 ORDER BY sort_order ASC, id ASC');
  const banners = bannersRaw.map((b) => ({
    id: Number(b.id),
    title: String(b.title),
    subtitle: String(b.subtitle),
    badgeText: String(b.badge_text ?? ''),
    buttonText: String(b.button_text),
    targetUrl: String(b.target_url),
    imageUrl: String(b.image_url),
    sortOrder: Number(b.sort_order),
    isActive: Boolean(b.is_active),
  }));

  const sectionsRaw = await dbAll('SELECT * FROM home_sections ORDER BY sort_order ASC, id ASC');
  const homeSections = sectionsRaw.map((s) => ({
    id: Number(s.id),
    sectionKey: String(s.section_key),
    title: String(s.title),
    subtitle: String(s.subtitle),
    sortOrder: Number(s.sort_order),
    isActive: Boolean(s.is_active),
    maxItems: Number(s.max_items),
  }));

  const categoriesRaw = await dbAll(
    'SELECT * FROM categories WHERE is_active = 1 ORDER BY sort_order ASC, id ASC'
  );
  const subsRaw = await dbAll(
    'SELECT * FROM subcategories WHERE is_active = 1 ORDER BY sort_order ASC, id ASC'
  );
  const countsRaw = await dbAll<{ category_id: number; count: number }>(
    'SELECT category_id, COUNT(*) as count FROM products WHERE is_active = 1 GROUP BY category_id'
  );
  const countMap = new Map(countsRaw.map((r) => [Number(r.category_id), Number(r.count)]));

  const categories = categoriesRaw.map((c) => {
    const id = Number(c.id);
    return {
      id,
      slug: String(c.slug),
      name: String(c.name),
      description: String(c.description),
      imageUrl: String(c.image_url),
      sortOrder: Number(c.sort_order),
      isFeatured: Boolean(c.is_featured),
      isActive: Boolean(c.is_active),
      productCount: countMap.get(id) ?? 0,
      subcategories: subsRaw
        .filter((s) => Number(s.category_id) === id)
        .map((s) => ({
          id: Number(s.id),
          categoryId: id,
          slug: String(s.slug),
          name: String(s.name),
          sortOrder: Number(s.sort_order),
        })),
    };
  });

  const activePromos = (await getActivePromotions()).map((p) => ({
    id: Number(p.id),
    name: String(p.name),
    description: String(p.description ?? ''),
    discountType: p.discount_type,
    discountValue: Number(p.discount_value),
    scopeType: p.scope_type,
    targetCategoryId: p.target_category_id != null ? Number(p.target_category_id) : null,
    showOnHome: Boolean(p.show_on_home),
    endsAt: String(p.ends_at),
  }));

  res.json({ settings, banners, homeSections, categories, activePromotions: activePromos });
});

storeRouter.get('/home', async (req, res) => {
  const [activePromos, userAdj, rows] = await Promise.all([
    getActivePromotions(),
    getUserPriceAdjustment(req),
    dbAll(`${BASE_PRODUCT_SELECT} WHERE p.is_active = 1 AND c.is_active = 1 ORDER BY p.id DESC`),
  ]);

  const allProducts = rows.map((r) => computeProductDTO(r, activePromos, userAdj));

  const featured = allProducts.filter((p) => p.isFeatured);
  const offers = allProducts.filter((p) => p.hasOffer);
  const bestSellers = [...allProducts]
    .filter((p) => p.isBestSeller || p.salesCount > 0)
    .sort((a, b) => Number(b.isBestSeller) - Number(a.isBestSeller) || b.salesCount - a.salesCount);
  const newArrivals = allProducts.filter((p) => p.isNewArrival);
  const recommended = allProducts.filter((p) => p.isRecommended);

  res.json({
    featured,
    offers,
    best_sellers: bestSellers,
    new_arrivals: newArrivals,
    recommended,
  });
});

storeRouter.get('/products', async (req, res) => {
  const categorySlug = String(req.query.category ?? '').trim();
  const subcategorySlug = String(req.query.subcategory ?? '').trim();
  const q = String(req.query.q ?? '').trim().toLowerCase();
  const brand = String(req.query.brand ?? '').trim();
  const specFilter = String(req.query.spec ?? '').trim();
  const onSale = req.query.onSale === 'true';
  const inStock = req.query.inStock === 'true';
  const minPrice = req.query.minPrice ? Number(req.query.minPrice) : null;
  const maxPrice = req.query.maxPrice ? Number(req.query.maxPrice) : null;
  const sort = String(req.query.sort ?? 'featured');

  const [activePromos, userAdj] = await Promise.all([
    getActivePromotions(),
    getUserPriceAdjustment(req),
  ]);

  let query = `${BASE_PRODUCT_SELECT} WHERE p.is_active = 1 AND c.is_active = 1`;
  const params: (string | number)[] = [];

  if (categorySlug) {
    query += ' AND c.slug = ?';
    params.push(categorySlug);
  }
  if (subcategorySlug) {
    query += ' AND s.slug = ?';
    params.push(subcategorySlug);
  }

  const rows = await dbAll(query, params);
  let products = rows.map((r) => computeProductDTO(r, activePromos, userAdj));

  const availableBrands = Array.from(new Set(products.map((p) => p.brand))).sort();
  const specFacets: Record<string, string[]> = {};
  for (const p of products) {
    for (const [k, v] of Object.entries(p.specs)) {
      if (!specFacets[k]) specFacets[k] = [];
      if (!specFacets[k].includes(v)) specFacets[k].push(v);
    }
  }

  if (q) {
    products = products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q) ||
        (p.subcategoryName ?? '').toLowerCase().includes(q) ||
        p.shortDescription.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q)
    );
  }

  if (brand) {
    products = products.filter((p) => p.brand.toLowerCase() === brand.toLowerCase());
  }

  if (specFilter && specFilter.includes(':')) {
    const [k, v] = specFilter.split(':', 2);
    products = products.filter((p) => p.specs[k] === v);
  }

  if (onSale) {
    products = products.filter((p) => p.hasOffer);
  }
  if (inStock) {
    products = products.filter((p) => p.stock > 0);
  }
  if (minPrice !== null && !Number.isNaN(minPrice)) {
    products = products.filter((p) => p.effectivePrice >= minPrice);
  }
  if (maxPrice !== null && !Number.isNaN(maxPrice)) {
    products = products.filter((p) => p.effectivePrice <= maxPrice);
  }

  switch (sort) {
    case 'price_asc':
      products.sort((a, b) => a.effectivePrice - b.effectivePrice);
      break;
    case 'price_desc':
      products.sort((a, b) => b.effectivePrice - a.effectivePrice);
      break;
    case 'bestsellers':
      products.sort((a, b) => b.salesCount - a.salesCount);
      break;
    case 'newest':
      products.sort((a, b) => b.id - a.id);
      break;
    default:
      products.sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured) || b.id - a.id);
      break;
  }

  res.json({
    products,
    facets: {
      brands: availableBrands,
      specs: specFacets,
    },
  });
});

storeRouter.get('/products/:slug', async (req, res) => {
  const [activePromos, userAdj, row] = await Promise.all([
    getActivePromotions(),
    getUserPriceAdjustment(req),
    dbGet(`${BASE_PRODUCT_SELECT} WHERE p.slug = ? AND p.is_active = 1`, [req.params.slug]),
  ]);

  if (!row) {
    res.status(404).json({ error: 'Producto no encontrado.' });
    return;
  }

  const product = computeProductDTO(row, activePromos, userAdj);

  const relatedRows = await dbAll(
    `${BASE_PRODUCT_SELECT} WHERE p.category_id = ? AND p.id != ? AND p.is_active = 1 ORDER BY p.is_featured DESC, p.sales_count DESC LIMIT 4`,
    [product.categoryId, product.id]
  );

  const related: ProductDTO[] = relatedRows.map((r) => computeProductDTO(r, activePromos, userAdj));
  res.json({ product, related });
});

storeRouter.get('/search-suggestions', async (req, res) => {
  const q = String(req.query.q ?? '').trim().toLowerCase();
  if (!q || q.length < 2) {
    res.json({ products: [], categories: [] });
    return;
  }
  const [activePromos, userAdj, rows, categories] = await Promise.all([
    getActivePromotions(),
    getUserPriceAdjustment(req),
    dbAll(
      `${BASE_PRODUCT_SELECT} WHERE p.is_active = 1 AND (LOWER(p.name) LIKE ? OR LOWER(p.brand) LIKE ? OR LOWER(c.name) LIKE ?) LIMIT 6`,
      [`%${q}%`, `%${q}%`, `%${q}%`]
    ),
    dbAll<{ id: number; slug: string; name: string; image_url: string }>(
      'SELECT id, slug, name, image_url FROM categories WHERE is_active = 1 AND LOWER(name) LIKE ? LIMIT 4',
      [`%${q}%`]
    ),
  ]);

  res.json({
    products: rows.map((r) => computeProductDTO(r, activePromos, userAdj)),
    categories: categories.map((c) => ({
      id: Number(c.id),
      slug: String(c.slug),
      name: String(c.name),
      imageUrl: String(c.image_url),
    })),
  });
});

storeRouter.post('/cart-sync', async (req, res) => {
  const ids = Array.isArray(req.body?.productIds)
    ? (req.body.productIds as unknown[]).map(Number).filter((n) => Number.isInteger(n) && n > 0)
    : [];
  if (ids.length === 0) {
    res.json({ items: [] });
    return;
  }
  const [activePromos, userAdj] = await Promise.all([
    getActivePromotions(),
    getUserPriceAdjustment(req),
  ]);
  const placeholders = ids.map(() => '?').join(',');
  const rows = await dbAll(
    `${BASE_PRODUCT_SELECT} WHERE p.id IN (${placeholders}) AND p.is_active = 1`,
    ids
  );

  res.json({
    items: rows.map((r) => {
      const dto = computeProductDTO(r, activePromos, userAdj);
      return {
        productId: dto.id,
        price: dto.price,
        effectivePrice: dto.effectivePrice,
        packUnits: dto.packUnits,
        allowLooseUnits: dto.allowLooseUnits,
        looseUnitPrice: dto.looseUnitPrice,
        looseBasePrice: dto.looseBasePrice,
        stock: dto.stock,
        variants: dto.variants,
      };
    }),
  });
});

const orderItemInputSchema = z
  .object({
    productId: z.number().int().positive(),
    variantLabel: z.string().optional().default(''),
    quantity: z.number().int().min(0).max(99),
    looseQuantity: z.number().int().min(0).max(999).optional().default(0),
  })
  .refine((i) => i.quantity + i.looseQuantity > 0, {
    message: 'Cada producto debe tener al menos 1 unidad.',
  });

const draftOrderSchema = z.object({
  draftOrderId: z.number().int().positive().optional(),
  items: z.array(orderItemInputSchema).min(1, 'El carrito está vacío'),
  notes: z.string().trim().max(500).optional().default(''),
  shippingAddress: z
    .object({
      firstName: z.string().trim().optional().default(''),
      lastName: z.string().trim().optional().default(''),
      email: z.string().trim().optional().default(''),
      phone: z.string().trim().optional().default(''),
      province: z.string().trim().optional().default(''),
      city: z.string().trim().optional().default(''),
      postalCode: z.string().trim().optional().default(''),
      street: z.string().trim().optional().default(''),
      streetNumber: z.string().trim().optional().default(''),
      floorApt: z.string().optional().default(''),
      addressNotes: z.string().optional().default(''),
      clubName: z.string().optional().default(''),
    })
    .optional()
    .default({}),
});

const createOrderSchema = z.object({
  draftOrderId: z.number().int().positive().optional(),
  items: z.array(orderItemInputSchema).min(1, 'El carrito está vacío'),
  notes: z.string().trim().max(500).optional().default(''),
  shippingAddress: z.object({
    firstName: z.string().trim().min(2, 'Ingresá tu nombre'),
    lastName: z.string().trim().min(2, 'Ingresá tu apellido'),
    email: z.string().trim().email('Ingresá un correo electrónico válido').toLowerCase(),
    phone: z.string().trim().min(6, 'Ingresá un celular de contacto válido'),
    province: z.string().trim().min(2, 'Ingresá tu provincia'),
    city: z.string().trim().min(2, 'Ingresá tu localidad'),
    postalCode: z.string().trim().min(3, 'Ingresá tu código postal'),
    street: z.string().trim().min(2, 'Ingresá la calle'),
    streetNumber: z.string().trim().min(1, 'Ingresá la altura/número'),
    floorApt: z.string().optional().default(''),
    addressNotes: z.string().optional().default(''),
    clubName: z.string().optional().default(''),
  }),
});

async function prepareOrderItems(
  items: z.infer<typeof orderItemInputSchema>[],
  userAdj: number,
  checkStock: boolean,
  reader: { get: <T = Record<string, unknown>>(sql: string, args?: (string | number | null)[]) => Promise<T | undefined> }
) {
  const activePromos = await getActivePromotions();
  let subtotal = 0;
  let discountTotal = 0;
  const preparedItems: {
    productId: number;
    productName: string;
    productBrand: string;
    variantLabel: string;
    quantity: number;
    looseQuantity: number;
    unitPrice: number;
    promoUnitPrice: number | null;
    looseUnitPrice: number | null;
    lineTotal: number;
    variants: ProductVariant[];
    currentStock: number;
    stockUnitsNeeded: number;
  }[] = [];

  for (const reqItem of items) {
    const pRow = await reader.get(`${BASE_PRODUCT_SELECT} WHERE p.id = ? AND p.is_active = 1`, [
      reqItem.productId,
    ]);
    if (!pRow) {
      throw new Error(`El producto #${reqItem.productId} ya no está disponible.`);
    }

    const dto = computeProductDTO(pRow, activePromos, userAdj);
    const updatedVariants = dto.variants.map((v) => ({ ...v }));
    let matchedVariant: ProductVariant | undefined;

    const looseQty = reqItem.looseQuantity ?? 0;
    if (looseQty > 0 && !dto.allowLooseUnits) {
      throw new Error(`"${dto.name}" no admite unidades sueltas.`);
    }

    const stockUnitsNeeded =
      reqItem.quantity +
      (looseQty > 0 ? (dto.packUnits === 1 ? looseQty : Math.max(1, Math.floor(looseQty / dto.packUnits))) : 0);

    if (reqItem.variantLabel && updatedVariants.length > 0) {
      const vIdx = updatedVariants.findIndex((v) => v.label === reqItem.variantLabel);
      if (vIdx === -1) {
        throw new Error(`La variante "${reqItem.variantLabel}" no existe para "${dto.name}".`);
      }
      matchedVariant = updatedVariants[vIdx];
      if (checkStock) {
        if (dto.stock < stockUnitsNeeded) {
          throw new Error(
            `Stock insuficiente para "${dto.name}". Disponible: ${dto.stock} unidad(es).`
          );
        }
        if (updatedVariants[vIdx].stock < reqItem.quantity) {
          throw new Error(
            `Stock insuficiente para "${dto.name}" (${reqItem.variantLabel}). Disponible: ${updatedVariants[vIdx].stock}.`
          );
        }
        updatedVariants[vIdx].stock -= reqItem.quantity;
      }
    } else if (checkStock && dto.stock < stockUnitsNeeded) {
      throw new Error(
        `Stock insuficiente para "${dto.name}". Disponible: ${dto.stock} unidad(es).`
      );
    }

    const unitPrice = matchedVariant?.basePrice ?? dto.price;
    const effectiveUnit = matchedVariant?.effectivePrice ?? dto.effectivePrice;
    const looseUnitEffective = looseQty > 0 ? dto.looseUnitPrice : null;
    const looseUnitBase = looseQty > 0 ? dto.looseBasePrice : 0;

    const lineTotal = effectiveUnit * reqItem.quantity + (looseUnitEffective ?? 0) * looseQty;
    subtotal += unitPrice * reqItem.quantity + looseUnitBase * looseQty;
    discountTotal +=
      (unitPrice - effectiveUnit) * reqItem.quantity +
      (looseUnitBase - (looseUnitEffective ?? 0)) * looseQty;

    preparedItems.push({
      productId: dto.id,
      productName: dto.name,
      productBrand: dto.brand,
      variantLabel: reqItem.variantLabel,
      quantity: reqItem.quantity,
      looseQuantity: looseQty,
      unitPrice,
      promoUnitPrice: effectiveUnit < unitPrice ? effectiveUnit : null,
      looseUnitPrice: looseUnitEffective,
      lineTotal,
      variants: updatedVariants,
      currentStock: dto.stock,
      stockUnitsNeeded,
    });
  }

  return { subtotal, discountTotal, total: subtotal - discountTotal, preparedItems };
}

// Save or update an unconfirmed draft order (can be updated unlimited times before confirming)
storeRouter.post('/orders/draft', requireAuth, async (req, res) => {
  const parsed = draftOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Datos inválidos.' });
    return;
  }

  const userRow = await dbGet<{ club_name: string; price_adjustment_percent: number }>(
    'SELECT club_name, price_adjustment_percent FROM users WHERE id = ?',
    [req.user!.userId]
  );
  const userAdj = Number(userRow?.price_adjustment_percent ?? 0);

  try {
    const saved = await withDbTransaction(async (tx) => {
      const { subtotal, discountTotal, total, preparedItems } = await prepareOrderItems(
        parsed.data.items,
        userAdj,
        false,
        tx
      );

      let orderId = parsed.data.draftOrderId;
      let orderNumber = '';

      if (orderId) {
        const existing = await tx.get<{ id: number; order_number: string; status: string }>(
          'SELECT id, order_number, status FROM orders WHERE id = ? AND user_id = ?',
          [orderId, req.user!.userId]
        );
        if (!existing) throw new Error('Pedido guardado no encontrado.');
        if (existing.status !== 'borrador') {
          throw new Error('Este pedido ya fue confirmado y no puede editarse.');
        }
        orderNumber = String(existing.order_number);
        await tx.run(
          `UPDATE orders SET
            subtotal = ?, discount_total = ?, total = ?, shipping_address_json = ?,
            notes = ?, club_name = ?, updated_at = datetime('now')
           WHERE id = ?`,
          [
            subtotal,
            discountTotal,
            total,
            JSON.stringify(parsed.data.shippingAddress),
            parsed.data.notes,
            parsed.data.shippingAddress.clubName || userRow?.club_name || '',
            orderId,
          ]
        );
        await tx.run('DELETE FROM order_items WHERE order_id = ?', [orderId]);
      } else {
        const year = new Date().getFullYear();
        const randSuffix = String(Math.floor(1000 + Math.random() * 9000));
        orderNumber = `BORR-${year}-${randSuffix}-${Date.now().toString().slice(-3)}`;

        const orderRes = await tx.run(
          `INSERT INTO orders (
            order_number, user_id, status, payment_status, payment_method,
            subtotal, discount_total, shipping_total, total, shipping_address_json, notes, club_name
          ) VALUES (?, ?, 'borrador', 'pendiente_acuerdo', 'acordar_con_tienda', ?, ?, 0, ?, ?, ?, ?)`,
          [
            orderNumber,
            req.user!.userId,
            subtotal,
            discountTotal,
            total,
            JSON.stringify(parsed.data.shippingAddress),
            parsed.data.notes,
            parsed.data.shippingAddress.clubName || userRow?.club_name || '',
          ]
        );
        orderId = orderRes.lastInsertRowid;
      }

      for (const item of preparedItems) {
        await tx.run(
          `INSERT INTO order_items (
            order_id, product_id, product_name, product_brand, variant_label,
            quantity, loose_quantity, unit_price, promo_unit_price, loose_unit_price, line_total
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            orderId,
            item.productId,
            item.productName,
            item.productBrand,
            item.variantLabel,
            item.quantity,
            item.looseQuantity,
            item.unitPrice,
            item.promoUnitPrice,
            item.looseUnitPrice,
            item.lineTotal,
          ]
        );
      }

      return { id: orderId, orderNumber, status: 'borrador', subtotal, discountTotal, total };
    });

    res.status(201).json({
      order: saved,
      message: `Pedido guardado (${saved.orderNumber}) sin confirmar. Podés modificarlo cuando quieras.`,
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Error al guardar pedido.' });
  }
});

storeRouter.put('/orders/:id/draft', requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  const parsed = draftOrderSchema.safeParse({ ...req.body, draftOrderId: id });
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Datos inválidos.' });
    return;
  }

  const userRow = await dbGet<{ club_name: string; price_adjustment_percent: number }>(
    'SELECT club_name, price_adjustment_percent FROM users WHERE id = ?',
    [req.user!.userId]
  );
  const userAdj = Number(userRow?.price_adjustment_percent ?? 0);

  try {
    const updated = await withDbTransaction(async (tx) => {
      const existing = await tx.get<{ id: number; order_number: string; status: string }>(
        'SELECT id, order_number, status FROM orders WHERE id = ? AND user_id = ?',
        [id, req.user!.userId]
      );
      if (!existing) throw new Error('Pedido guardado no encontrado.');
      if (existing.status !== 'borrador') {
        throw new Error('Este pedido ya fue confirmado y no se puede modificar.');
      }

      const { subtotal, discountTotal, total, preparedItems } = await prepareOrderItems(
        parsed.data.items,
        userAdj,
        false,
        tx
      );

      await tx.run(
        `UPDATE orders SET
          subtotal = ?, discount_total = ?, total = ?, shipping_address_json = ?,
          notes = ?, updated_at = datetime('now')
         WHERE id = ?`,
        [
          subtotal,
          discountTotal,
          total,
          JSON.stringify(parsed.data.shippingAddress),
          parsed.data.notes,
          id,
        ]
      );
      await tx.run('DELETE FROM order_items WHERE order_id = ?', [id]);
      for (const item of preparedItems) {
        await tx.run(
          `INSERT INTO order_items (
            order_id, product_id, product_name, product_brand, variant_label,
            quantity, loose_quantity, unit_price, promo_unit_price, loose_unit_price, line_total
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            item.productId,
            item.productName,
            item.productBrand,
            item.variantLabel,
            item.quantity,
            item.looseQuantity,
            item.unitPrice,
            item.promoUnitPrice,
            item.looseUnitPrice,
            item.lineTotal,
          ]
        );
      }

      return { id, orderNumber: String(existing.order_number), subtotal, discountTotal, total };
    });

    res.json({ order: updated, message: 'Pedido guardado actualizado.' });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Error al actualizar.' });
  }
});

storeRouter.delete('/orders/:id/draft', requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  const existing = await dbGet<{ id: number; status: string }>(
    'SELECT id, status FROM orders WHERE id = ? AND user_id = ?',
    [id, req.user!.userId]
  );
  if (!existing) {
    res.status(404).json({ error: 'Pedido guardado no encontrado.' });
    return;
  }
  if (existing.status !== 'borrador') {
    res.status(400).json({ error: 'No podés eliminar un pedido ya confirmado.' });
    return;
  }
  await dbRun('DELETE FROM orders WHERE id = ?', [id]);
  res.json({ ok: true });
});

// Confirm & submit order (requires ALL mandatory contact & shipping fields)
storeRouter.post('/orders', requireAuth, async (req, res) => {
  const parsed = createOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error:
        parsed.error.issues[0]?.message ??
        'Completá todos los datos obligatorios de contacto y entrega para confirmar el pedido.',
    });
    return;
  }

  const addr = parsed.data.shippingAddress;
  const userRow = await dbGet<{ email: string; club_name: string; price_adjustment_percent: number }>(
    'SELECT email, club_name, price_adjustment_percent FROM users WHERE id = ?',
    [req.user!.userId]
  );
  const userAdj = Number(userRow?.price_adjustment_percent ?? 0);

  if (addr.email !== userRow?.email) {
    const conflict = await dbGet('SELECT id FROM users WHERE email = ? AND id != ?', [
      addr.email,
      req.user!.userId,
    ]);
    if (conflict) {
      res.status(409).json({ error: 'Ese correo electrónico ya pertenece a otra cuenta.' });
      return;
    }
  }

  try {
    const created = await withDbTransaction(async (tx) => {
      const { subtotal, discountTotal, total, preparedItems } = await prepareOrderItems(
        parsed.data.items,
        userAdj,
        true,
        tx
      );

      const year = new Date().getFullYear();
      const randSuffix = String(Math.floor(1000 + Math.random() * 9000));
      const orderNumber = `GL-${year}-${randSuffix}-${Date.now().toString().slice(-3)}`;

      let orderId = parsed.data.draftOrderId;
      if (orderId) {
        const existing = await tx.get<{ id: number; status: string }>(
          'SELECT id, status FROM orders WHERE id = ? AND user_id = ?',
          [orderId, req.user!.userId]
        );
        if (!existing || existing.status !== 'borrador') {
          orderId = undefined;
        }
      }

      if (orderId) {
        await tx.run(
          `UPDATE orders SET
            order_number = ?, status = 'pendiente', subtotal = ?, discount_total = ?,
            total = ?, shipping_address_json = ?, notes = ?, club_name = ?,
            updated_at = datetime('now')
           WHERE id = ?`,
          [
            orderNumber,
            subtotal,
            discountTotal,
            total,
            JSON.stringify(addr),
            parsed.data.notes,
            addr.clubName || userRow?.club_name || '',
            orderId,
          ]
        );
        await tx.run('DELETE FROM order_items WHERE order_id = ?', [orderId]);
      } else {
        const orderRes = await tx.run(
          `INSERT INTO orders (
            order_number, user_id, status, payment_status, payment_method,
            subtotal, discount_total, shipping_total, total, shipping_address_json, notes, club_name
          ) VALUES (?, ?, 'pendiente', 'pendiente_acuerdo', 'acordar_con_tienda', ?, ?, 0, ?, ?, ?, ?)`,
          [
            orderNumber,
            req.user!.userId,
            subtotal,
            discountTotal,
            total,
            JSON.stringify(addr),
            parsed.data.notes,
            addr.clubName || userRow?.club_name || '',
          ]
        );
        orderId = orderRes.lastInsertRowid;
      }

      for (const item of preparedItems) {
        await tx.run(
          `INSERT INTO order_items (
            order_id, product_id, product_name, product_brand, variant_label,
            quantity, loose_quantity, unit_price, promo_unit_price, loose_unit_price, line_total
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            orderId,
            item.productId,
            item.productName,
            item.productBrand,
            item.variantLabel,
            item.quantity,
            item.looseQuantity,
            item.unitPrice,
            item.promoUnitPrice,
            item.looseUnitPrice,
            item.lineTotal,
          ]
        );
        await tx.run(
          `UPDATE products
           SET stock = ?, variants_json = ?, sales_count = sales_count + ?
           WHERE id = ?`,
          [
            Math.max(0, item.currentStock - item.stockUnitsNeeded),
            JSON.stringify(
              item.variants.map(({ id, label, type, stock, price }) => ({
                id,
                label,
                type,
                stock,
                ...(price != null ? { price } : {}),
              }))
            ),
            Math.max(1, item.quantity),
            item.productId,
          ]
        );
      }

      // Sync completed profile fields to the user's account automatically
      await tx.run(
        `UPDATE users SET
          email = ?, first_name = ?, last_name = ?, phone = ?, province = ?, city = ?,
          postal_code = ?, street = ?, street_number = ?, floor_apt = ?, address_notes = ?,
          club_name = ?, updated_at = datetime('now')
         WHERE id = ?`,
        [
          addr.email,
          addr.firstName,
          addr.lastName,
          addr.phone,
          addr.province,
          addr.city,
          addr.postalCode,
          addr.street,
          addr.streetNumber,
          addr.floorApt || '',
          addr.addressNotes || '',
          addr.clubName || userRow?.club_name || '',
          req.user!.userId,
        ]
      );

      return {
        id: orderId,
        orderNumber,
        status: 'pendiente',
        subtotal,
        discountTotal,
        total,
        items: preparedItems,
      };
    });

    res.status(201).json({
      order: created,
      message: `Pedido ${created.orderNumber} confirmado con éxito.`,
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'No se pudo procesar el pedido.' });
  }
});

storeRouter.get('/orders/mine', requireAuth, async (req, res) => {
  const orders = await dbAll('SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC', [
    req.user!.userId,
  ]);
  const [activePromos, userAdj] = await Promise.all([
    getActivePromotions(),
    getUserPriceAdjustment(req),
  ]);

  const mapped = await Promise.all(
    orders.map(async (o) => {
      const items = await dbAll(
        `SELECT oi.*, p.slug as product_slug, p.images_json, p.stock as product_stock,
                p.price as current_price, p.promo_price as current_promo_price, p.category_id, p.variants_json
         FROM order_items oi
         LEFT JOIN products p ON p.id = oi.product_id
         WHERE oi.order_id = ?`,
        [Number(o.id)]
      );
      return {
        id: Number(o.id),
        orderNumber: String(o.order_number),
        status: String(o.status),
        paymentStatus: String(o.payment_status),
        paymentMethod: String(o.payment_method),
        subtotal: Number(o.subtotal),
        discountTotal: Number(o.discount_total),
        shippingTotal: Number(o.shipping_total),
        total: Number(o.total),
        shippingAddress: JSON.parse(String(o.shipping_address_json || '{}')),
        notes: String(o.notes ?? ''),
        createdAt: String(o.created_at),
        items: items.map((i) => {
          let images: string[] = [];
          try {
            images = JSON.parse(String(i.images_json || '[]'));
          } catch {
            images = [];
          }
          const dto =
            i.current_price != null
              ? computeProductDTO(
                  {
                    id: i.product_id,
                    slug: i.product_slug,
                    name: i.product_name,
                    brand: i.product_brand,
                    category_id: i.category_id,
                    short_description: '',
                    description: '',
                    price: i.current_price,
                    promo_price: i.current_promo_price,
                    stock: i.product_stock,
                    images_json: i.images_json,
                    specs_json: '{}',
                    variants_json: i.variants_json,
                    created_at: '',
                  },
                  activePromos,
                  userAdj
                )
              : null;
          return {
            id: Number(i.id),
            productId: Number(i.product_id),
            productSlug: i.product_slug ? String(i.product_slug) : '',
            productImage: images[0] || '/images/cat-paletas.jpg',
            productName: String(i.product_name),
            productBrand: String(i.product_brand),
            variantLabel: String(i.variant_label ?? ''),
            quantity: Number(i.quantity),
            looseQuantity: Number(i.loose_quantity ?? 0),
            unitPrice: Number(i.unit_price),
            promoUnitPrice: i.promo_unit_price != null ? Number(i.promo_unit_price) : null,
            looseUnitPrice: i.loose_unit_price != null ? Number(i.loose_unit_price) : null,
            lineTotal: Number(i.line_total),
            currentPrice: dto?.price ?? Number(i.unit_price),
            currentEffectivePrice: dto?.effectivePrice ?? Number(i.promo_unit_price ?? i.unit_price),
            packUnits: dto?.packUnits ?? 1,
            allowLooseUnits: dto?.allowLooseUnits ?? false,
            currentLooseUnitPrice: dto?.looseUnitPrice ?? Number(i.loose_unit_price ?? 0),
            currentLooseBasePrice: dto?.looseBasePrice ?? Number(i.loose_unit_price ?? 0),
            maxStock: dto?.stock ?? 99,
          };
        }),
      };
    })
  );

  res.json({ orders: mapped });
});
