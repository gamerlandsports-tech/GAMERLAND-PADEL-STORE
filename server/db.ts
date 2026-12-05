import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';

export type SqlParam = string | number | null | bigint;

export interface RunResult {
  lastInsertRowid: number;
  changes: number;
}

export interface DbExecutor {
  all<T = Record<string, unknown>>(sql: string, args?: SqlParam[]): Promise<T[]>;
  get<T = Record<string, unknown>>(sql: string, args?: SqlParam[]): Promise<T | undefined>;
  run(sql: string, args?: SqlParam[]): Promise<RunResult>;
}

type LocalDb = {
  exec(sql: string): void;
  prepare(sql: string): {
    all(...args: SqlParam[]): unknown[];
    get(...args: SqlParam[]): unknown;
    run(...args: SqlParam[]): { lastInsertRowid: number | bigint; changes: number | bigint };
  };
};

type RemoteClient = {
  execute(stmt: { sql: string; args?: SqlParam[] }): Promise<{
    rows: Record<string, unknown>[];
    lastInsertRowid?: bigint;
    rowsAffected: number;
  }>;
  executeMultiple(sql: string): Promise<void>;
  transaction(mode?: 'write' | 'read' | 'deferred'): Promise<{
    execute(stmt: { sql: string; args?: SqlParam[] }): Promise<{
      rows: Record<string, unknown>[];
      lastInsertRowid?: bigint;
      rowsAffected: number;
    }>;
    commit(): Promise<void>;
    rollback(): Promise<void>;
  }>;
};

let localDb: LocalDb | null = null;
let remoteClient: RemoteClient | null = null;
let initPromise: Promise<void> | null = null;
let cachedJwtSecret: string | null = null;

async function getDriver(): Promise<{ mode: 'turso'; client: RemoteClient } | { mode: 'local'; db: LocalDb }> {
  const tursoUrl = process.env.TURSO_DATABASE_URL?.trim();
  if (tursoUrl) {
    if (!remoteClient) {
      const { createClient } = await import('@libsql/client/web');
      const normalizedUrl = tursoUrl.startsWith('libsql://')
        ? tursoUrl.replace(/^libsql:\/\//, 'https://')
        : tursoUrl;
      remoteClient = createClient({
        url: normalizedUrl,
        authToken: process.env.TURSO_AUTH_TOKEN?.trim(),
      }) as unknown as RemoteClient;
    }
    return { mode: 'turso', client: remoteClient };
  }

  if (!localDb) {
    const dataDir = path.resolve(process.cwd(), 'data');
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    const { DatabaseSync } = await import('node:sqlite');
    const instance = new DatabaseSync(path.join(dataDir, 'store.db')) as unknown as LocalDb;
    instance.exec('PRAGMA journal_mode = WAL;');
    instance.exec('PRAGMA foreign_keys = ON;');
    localDb = instance;
  }
  return { mode: 'local', db: localDb };
}

export async function dbAll<T = Record<string, unknown>>(
  sql: string,
  args: SqlParam[] = []
): Promise<T[]> {
  const drv = await getDriver();
  if (drv.mode === 'turso') {
    const res = await drv.client.execute({ sql, args });
    return res.rows.map((r) => ({ ...r })) as T[];
  }
  return drv.db.prepare(sql).all(...args) as T[];
}

export async function dbGet<T = Record<string, unknown>>(
  sql: string,
  args: SqlParam[] = []
): Promise<T | undefined> {
  const drv = await getDriver();
  if (drv.mode === 'turso') {
    const res = await drv.client.execute({ sql, args });
    const row = res.rows[0];
    return row ? ({ ...row } as T) : undefined;
  }
  return drv.db.prepare(sql).get(...args) as T | undefined;
}

export async function dbRun(sql: string, args: SqlParam[] = []): Promise<RunResult> {
  const drv = await getDriver();
  if (drv.mode === 'turso') {
    const res = await drv.client.execute({ sql, args });
    return {
      lastInsertRowid: res.lastInsertRowid != null ? Number(res.lastInsertRowid) : 0,
      changes: res.rowsAffected ?? 0,
    };
  }
  const res = drv.db.prepare(sql).run(...args);
  return {
    lastInsertRowid: Number(res.lastInsertRowid),
    changes: Number(res.changes),
  };
}

export async function dbExec(sql: string): Promise<void> {
  const drv = await getDriver();
  if (drv.mode === 'turso') {
    await drv.client.executeMultiple(sql);
    return;
  }
  drv.db.exec(sql);
}

export async function withDbTransaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T> {
  const drv = await getDriver();
  if (drv.mode === 'turso') {
    const tx = await drv.client.transaction('write');
    try {
      const executor: DbExecutor = {
        async all<R = Record<string, unknown>>(sql: string, args: SqlParam[] = []) {
          const res = await tx.execute({ sql, args });
          return res.rows.map((r) => ({ ...r })) as R[];
        },
        async get<R = Record<string, unknown>>(sql: string, args: SqlParam[] = []) {
          const res = await tx.execute({ sql, args });
          return res.rows[0] ? ({ ...res.rows[0] } as R) : undefined;
        },
        async run(sql: string, args: SqlParam[] = []) {
          const res = await tx.execute({ sql, args });
          return {
            lastInsertRowid: res.lastInsertRowid != null ? Number(res.lastInsertRowid) : 0,
            changes: res.rowsAffected ?? 0,
          };
        },
      };
      const result = await fn(executor);
      await tx.commit();
      return result;
    } catch (err) {
      await tx.rollback();
      throw err;
    }
  }

  drv.db.exec('BEGIN IMMEDIATE');
  try {
    const executor: DbExecutor = {
      async all<R = Record<string, unknown>>(sql: string, args: SqlParam[] = []) {
        return drv.db.prepare(sql).all(...args) as R[];
      },
      async get<R = Record<string, unknown>>(sql: string, args: SqlParam[] = []) {
        return drv.db.prepare(sql).get(...args) as R | undefined;
      },
      async run(sql: string, args: SqlParam[] = []) {
        const res = drv.db.prepare(sql).run(...args);
        return {
          lastInsertRowid: Number(res.lastInsertRowid),
          changes: Number(res.changes),
        };
      },
    };
    const result = await fn(executor);
    drv.db.exec('COMMIT');
    return result;
  } catch (err) {
    drv.db.exec('ROLLBACK');
    throw err;
  }
}

export async function ensureDbReady(): Promise<void> {
  if (!initPromise) {
    initPromise = initDatabaseInternal().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  await initPromise;
}

async function initDatabaseInternal(): Promise<void> {
  try {
    const ready = await dbGet<{ value: string }>(
      "SELECT value FROM store_settings WHERE key = 'schema_v1_ready'"
    );
    if (ready?.value === '1') {
      return;
    }
  } catch {
    // Table not created yet -> continue with full schema creation
  }

  const schemaStatements = [
    `CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      role TEXT NOT NULL DEFAULT 'customer' CHECK(role IN ('customer', 'admin')),
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      email_verified INTEGER NOT NULL DEFAULT 0,
      verification_token TEXT,
      reset_token TEXT,
      reset_token_expires TEXT,
      first_name TEXT NOT NULL,
      last_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      province TEXT NOT NULL,
      city TEXT NOT NULL,
      postal_code TEXT NOT NULL,
      street TEXT NOT NULL,
      street_number TEXT NOT NULL,
      floor_apt TEXT DEFAULT '',
      address_notes TEXT DEFAULT '',
      club_name TEXT DEFAULT '',
      price_adjustment_percent REAL NOT NULL DEFAULT 0,
      pricing_label TEXT NOT NULL DEFAULT '',
      accepted_terms INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS banners (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL,
      badge_text TEXT DEFAULT '',
      button_text TEXT NOT NULL,
      target_url TEXT NOT NULL,
      image_url TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1
    )`,
    `CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      image_url TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_featured INTEGER NOT NULL DEFAULT 1,
      is_active INTEGER NOT NULL DEFAULT 1
    )`,
    `CREATE TABLE IF NOT EXISTS subcategories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
      slug TEXT NOT NULL,
      name TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      UNIQUE(category_id, slug)
    )`,
    `CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      sku TEXT UNIQUE,
      name TEXT NOT NULL,
      brand TEXT NOT NULL,
      category_id INTEGER NOT NULL REFERENCES categories(id),
      subcategory_id INTEGER REFERENCES subcategories(id) ON DELETE SET NULL,
      short_description TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      price REAL NOT NULL,
      promo_price REAL,
      stock INTEGER NOT NULL DEFAULT 0,
      images_json TEXT NOT NULL DEFAULT '[]',
      specs_json TEXT NOT NULL DEFAULT '{}',
      variants_json TEXT NOT NULL DEFAULT '[]',
      is_featured INTEGER NOT NULL DEFAULT 0,
      is_best_seller INTEGER NOT NULL DEFAULT 0,
      is_new_arrival INTEGER NOT NULL DEFAULT 0,
      is_recommended INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      is_sample INTEGER NOT NULL DEFAULT 0,
      pack_units INTEGER NOT NULL DEFAULT 1,
      allow_loose_units INTEGER NOT NULL DEFAULT 0,
      sales_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS home_sections (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      section_key TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      max_items INTEGER NOT NULL DEFAULT 8
    )`,
    `CREATE TABLE IF NOT EXISTS promotions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT DEFAULT '',
      discount_type TEXT NOT NULL CHECK(discount_type IN ('percent', 'fixed')),
      discount_value REAL NOT NULL,
      scope_type TEXT NOT NULL CHECK(scope_type IN ('product', 'category')),
      target_product_ids_json TEXT NOT NULL DEFAULT '[]',
      target_category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
      starts_at TEXT NOT NULL,
      ends_at TEXT NOT NULL,
      show_on_home INTEGER NOT NULL DEFAULT 1,
      is_active INTEGER NOT NULL DEFAULT 1
    )`,
    `CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT NOT NULL UNIQUE,
      user_id INTEGER NOT NULL REFERENCES users(id),
      status TEXT NOT NULL DEFAULT 'pendiente',
      payment_status TEXT NOT NULL DEFAULT 'pendiente_acuerdo',
      payment_method TEXT NOT NULL DEFAULT 'acordar_con_tienda',
      subtotal REAL NOT NULL,
      discount_total REAL NOT NULL DEFAULT 0,
      shipping_total REAL NOT NULL DEFAULT 0,
      total REAL NOT NULL,
      shipping_address_json TEXT NOT NULL,
      notes TEXT DEFAULT '',
      club_name TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id),
      product_name TEXT NOT NULL,
      product_brand TEXT NOT NULL,
      variant_label TEXT DEFAULT '',
      quantity INTEGER NOT NULL,
      unit_price REAL NOT NULL,
      promo_unit_price REAL,
      loose_quantity INTEGER NOT NULL DEFAULT 0,
      loose_unit_price REAL,
      line_total REAL NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS store_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )`,
  ];

  for (const stmt of schemaStatements) {
    await dbRun(stmt);
  }

  const userCols = await dbAll<{ name: string }>('PRAGMA table_info(users)');
  if (!userCols.some((c) => c.name === 'price_adjustment_percent')) {
    await dbRun('ALTER TABLE users ADD COLUMN price_adjustment_percent REAL NOT NULL DEFAULT 0');
  }
  if (!userCols.some((c) => c.name === 'pricing_label')) {
    await dbRun("ALTER TABLE users ADD COLUMN pricing_label TEXT NOT NULL DEFAULT ''");
  }

  const prodCols = await dbAll<{ name: string }>('PRAGMA table_info(products)');
  if (!prodCols.some((c) => c.name === 'pack_units')) {
    await dbRun('ALTER TABLE products ADD COLUMN pack_units INTEGER NOT NULL DEFAULT 1');
  }
  if (!prodCols.some((c) => c.name === 'allow_loose_units')) {
    await dbRun('ALTER TABLE products ADD COLUMN allow_loose_units INTEGER NOT NULL DEFAULT 0');
  }

  const oiCols = await dbAll<{ name: string }>('PRAGMA table_info(order_items)');
  if (!oiCols.some((c) => c.name === 'loose_quantity')) {
    await dbRun('ALTER TABLE order_items ADD COLUMN loose_quantity INTEGER NOT NULL DEFAULT 0');
  }
  if (!oiCols.some((c) => c.name === 'loose_unit_price')) {
    await dbRun('ALTER TABLE order_items ADD COLUMN loose_unit_price REAL');
  }

  await seedInitialData();
  await setSetting('schema_v1_ready', '1');
}

export async function getSetting(key: string, fallback = ''): Promise<string> {
  const row = await dbGet<{ value: string }>('SELECT value FROM store_settings WHERE key = ?', [key]);
  return row ? row.value : fallback;
}

export async function setSetting(key: string, value: string): Promise<void> {
  await dbRun(
    'INSERT INTO store_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    [key, value]
  );
}

export async function getJwtSecret(): Promise<string> {
  const envSecret = process.env.JWT_SECRET?.trim();
  if (envSecret) return envSecret;
  if (cachedJwtSecret) return cachedJwtSecret;
  const existing = await getSetting('jwt_secret');
  if (existing) {
    cachedJwtSecret = existing;
    return existing;
  }
  const generated = crypto.randomBytes(48).toString('hex');
  await setSetting('jwt_secret', generated);
  cachedJwtSecret = generated;
  return generated;
}

async function seedInitialData(): Promise<void> {
  await getJwtSecret();
  const defaultSettings: Record<string, string> = {
    store_name: 'GAMERLAND PADEL STORE',
    store_tagline: 'Equipamiento e Infraestructura Profesional de Pádel',
    contact_email: 'ventas@gamerlandpadel.com',
    whatsapp_number: '+54 9 11 5555-0199',
    payments_online_enabled: 'false',
    payment_notice:
      'Checkout en modo reserva de pedido: los medios de cobro online (Mercado Pago / Transferencia) se habilitarán próximamente. Confirmá tu pedido y coordinamos el pago y envío.',
    shipping_notice: 'Envíos a todo el país y asesoramiento directo para clubes.',
    currency_symbol: '$',
  };
  for (const [k, v] of Object.entries(defaultSettings)) {
    const exists = await dbGet('SELECT 1 FROM store_settings WHERE key = ?', [k]);
    if (!exists) await setSetting(k, v);
  }

  const adminExists = await dbGet("SELECT id FROM users WHERE role = 'admin'");
  if (!adminExists) {
    const adminEmail = (process.env.ADMIN_INITIAL_EMAIL || 'gamerlandsports@gmail.com').toLowerCase();
    const adminPassword = process.env.ADMIN_INITIAL_PASSWORD || 'FeliAguTito2027';
    const hash = bcrypt.hashSync(adminPassword, 10);
    await dbRun(
      `INSERT INTO users (
        role, email, password_hash, email_verified, first_name, last_name, phone,
        province, city, postal_code, street, street_number, club_name, accepted_terms
      ) VALUES (
        'admin', ?, ?, 1, 'Administrador', 'Gamerland', '+54 9 11 5555-0100',
        'Buenos Aires', 'CABA', '1425', 'Av. del Libertador', '4500', 'Gamerland Padel Club', 1
      )`,
      [adminEmail, hash]
    );
  }

  const catCount = Number((await dbGet<{ c: number }>('SELECT COUNT(*) as c FROM categories'))?.c ?? 0);
  if (catCount === 0) {
    const categories = [
      {
        slug: 'pelotas',
        name: 'PELOTAS',
        description: 'Tubos presurizados de competición, entrenamiento y packs por volumen para clubes.',
        image_url: '/images/cat-pelotas.jpg',
        sort_order: 1,
        subs: [
          { slug: 'entrenamiento', name: 'Entrenamiento' },
          { slug: 'competicion', name: 'Competición' },
          { slug: 'packs-promocionales', name: 'Packs promocionales' },
        ],
      },
      {
        slug: 'accesorios',
        name: 'ACCESORIOS',
        description: 'Overgrips, protectores de carbono, muñequeras técnicas y antivibradores.',
        image_url: '/images/cat-accesorios.svg',
        sort_order: 2,
        subs: [
          { slug: 'grips-y-overgrips', name: 'Grips y Overgrips' },
          { slug: 'protectores', name: 'Protectores de Marco' },
          { slug: 'munequeras-y-otros', name: 'Muñequeras y Complementos' },
        ],
      },
      {
        slug: 'paletas',
        name: 'PALETAS',
        description: 'Paletas de carbono 3K, 12K y 18K diseñadas para control, potencia o juego híbrido.',
        image_url: '/images/cat-paletas.jpg',
        sort_order: 3,
        subs: [
          { slug: 'principiantes', name: 'Principiantes' },
          { slug: 'intermedias', name: 'Intermedias' },
          { slug: 'avanzadas', name: 'Avanzadas' },
          { slug: 'profesionales', name: 'Profesionales' },
        ],
      },
      {
        slug: 'zapatillas',
        name: 'ZAPATILLAS',
        description: 'Calzado técnico con suela espiga y omni de máxima tracción y estabilidad lateral.',
        image_url: '/images/cat-zapatillas.jpg',
        sort_order: 4,
        subs: [
          { slug: 'hombre', name: 'Hombre' },
          { slug: 'mujer', name: 'Mujer' },
          { slug: 'unisex', name: 'Unisex' },
        ],
      },
      {
        slug: 'bolsos',
        name: 'BOLSOS',
        description: 'Paleteros térmicos y mochilas ergonómicas con compartimento ventilado para calzado.',
        image_url: '/images/cat-bolsos.jpg',
        sort_order: 5,
        subs: [
          { slug: 'paleteros-pro', name: 'Paleteros Pro' },
          { slug: 'mochilas', name: 'Mochilas Técnicas' },
        ],
      },
      {
        slug: 'indumentaria',
        name: 'INDUMENTARIA',
        description: 'Remeras, shorts, polleras y camperas con tejidos respirables de secado rápido.',
        image_url: '/images/cat-indumentaria.svg',
        sort_order: 6,
        subs: [
          { slug: 'hombre', name: 'Hombre' },
          { slug: 'mujer', name: 'Mujer' },
          { slug: 'equipos-clubes', name: 'Equipos y Clubes' },
        ],
      },
      {
        slug: 'cesped-sintetico',
        name: 'CÉSPED SINTÉTICO',
        description: 'Superficies monofilamento y fibriladas homologadas de alto rendimiento para clubes.',
        image_url: '/images/cat-cesped.jpg',
        sort_order: 7,
        subs: [
          { slug: 'monofilamento-pro', name: 'Monofilamento Pro' },
          { slug: 'fibrilado', name: 'Fibrilado Alto Tránsito' },
        ],
      },
      {
        slug: 'canchas-de-padel',
        name: 'CANCHAS DE PÁDEL',
        description: 'Estructuras panorámicas, blindex templado 12mm e iluminación LED profesional.',
        image_url: '/images/cat-canchas.svg',
        sort_order: 8,
        subs: [
          { slug: 'panoramicas', name: 'Canchas Panorámicas' },
          { slug: 'estandar', name: 'Canchas Estándar' },
          { slug: 'iluminacion-led', name: 'Iluminación LED' },
        ],
      },
    ];

    for (const cat of categories) {
      const res = await dbRun(
        'INSERT INTO categories (slug, name, description, image_url, sort_order, is_featured, is_active) VALUES (?, ?, ?, ?, ?, 1, 1)',
        [cat.slug, cat.name, cat.description, cat.image_url, cat.sort_order]
      );
      const catId = res.lastInsertRowid;
      for (let i = 0; i < cat.subs.length; i++) {
        const sub = cat.subs[i];
        await dbRun(
          'INSERT INTO subcategories (category_id, slug, name, sort_order, is_active) VALUES (?, ?, ?, ?, 1)',
          [catId, sub.slug, sub.name, i + 1]
        );
      }
    }
  }

  const bannerCount = Number((await dbGet<{ c: number }>('SELECT COUNT(*) as c FROM banners'))?.c ?? 0);
  if (bannerCount === 0) {
    await dbRun(
      `INSERT INTO banners (title, subtitle, badge_text, button_text, target_url, image_url, sort_order, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
      [
        'PRECISIÓN EN CARBONO 12K',
        'Descubrí la nueva generación de paletas, calzado técnico y equipamiento oficial diseñado para dominar la red.',
        'TEMPORADA 2026 · LANZAMIENTO',
        'Explorar Paletas',
        '/categoria/paletas',
        '/images/hero-main.jpg',
        1,
      ]
    );
    await dbRun(
      `INSERT INTO banners (title, subtitle, badge_text, button_text, target_url, image_url, sort_order, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
      [
        'INFRAESTRUCTURA PARA TU CLUB',
        'Canchas panorámicas llave en mano, blindex templado y césped monofilamento de grado torneo.',
        'PROYECTOS & CLUBES',
        'Ver Infraestructura',
        '/categoria/canchas-de-padel',
        '/images/hero-courts.jpg',
        2,
      ]
    );
  }

  const secCount = Number((await dbGet<{ c: number }>('SELECT COUNT(*) as c FROM home_sections'))?.c ?? 0);
  if (secCount === 0) {
    const sections = [
      ['hero', 'Campañas Destacadas', 'Lanzamientos e infraestructura de primer nivel', 1, 1, 5],
      ['categories', 'Categorías Especializadas', 'Todo lo que necesitás dentro y fuera de la cancha', 2, 1, 8],
      ['featured', 'Productos Destacados', 'Selección curada de equipamiento de alto rendimiento', 3, 1, 8],
      ['offers', 'Ofertas Especiales', 'Oportunidades vigentes en equipamiento seleccionado', 4, 1, 8],
      ['best_sellers', 'Más Vendidos', 'Los favoritos de jugadores y clubes en todo el país', 5, 1, 4],
      ['new_arrivals', 'Nuevos Ingresos', 'Últimas novedades incorporadas al catálogo', 6, 1, 4],
      ['recommended', 'Recomendados Gamerland', 'Elegidos por nuestros especialistas según nivel de juego', 7, 1, 4],
    ];
    for (const s of sections) {
      await dbRun(
        'INSERT INTO home_sections (section_key, title, subtitle, sort_order, is_active, max_items) VALUES (?, ?, ?, ?, ?, ?)',
        [...s]
      );
    }
  }

  const prodCount = Number((await dbGet<{ c: number }>('SELECT COUNT(*) as c FROM products'))?.c ?? 0);
  if (prodCount === 0) {
    await seedSampleCatalog();
  }
}

export async function seedSampleCatalog(): Promise<void> {
  const getCatId = async (slug: string) =>
    (await dbGet<{ id: number }>('SELECT id FROM categories WHERE slug = ?', [slug]))?.id;
  const getSubId = async (catId: number, slug: string) =>
    (
      await dbGet<{ id: number }>(
        'SELECT id FROM subcategories WHERE category_id = ? AND slug = ?',
        [catId, slug]
      )
    )?.id ?? null;

  const catPaletas = (await getCatId('paletas'))!;
  const catPelotas = (await getCatId('pelotas'))!;
  const catZapatillas = (await getCatId('zapatillas'))!;
  const catAccesorios = (await getCatId('accesorios'))!;
  const catBolsos = (await getCatId('bolsos'))!;
  const catIndumentaria = (await getCatId('indumentaria'))!;
  const catCesped = (await getCatId('cesped-sintetico'))!;
  const catCanchas = (await getCatId('canchas-de-padel'))!;

  const sampleProducts = [
    {
      slug: 'paleta-gamerland-apex-12k',
      sku: 'GL-PAL-001',
      name: 'Paleta Apex Carbon 12K Pro (Muestra)',
      brand: 'Bullpadel',
      category_id: catPaletas,
      subcategory_id: await getSubId(catPaletas, 'profesionales'),
      short_description: 'Formato diamante, balance alto y núcleo MultiEVA para máxima pegada.',
      description:
        'Artículo de demostración del catálogo inicial (editable o eliminable desde Administración). Construcción en carbono 12K con superficie rugosa 3D para potenciar efectos en víbora y remate.',
      price: 349000,
      promo_price: 299000,
      stock: 14,
      images_json: JSON.stringify(['/images/cat-paletas.jpg']),
      specs_json: JSON.stringify({
        Forma: 'Diamante',
        Balance: 'Alto',
        Cara: 'Carbono 12K',
        Núcleo: 'MultiEVA',
        Peso: '365g - 375g',
      }),
      variants_json: JSON.stringify([
        { id: 'v1', label: '365g · Grip Standard', type: 'Peso', stock: 8 },
        { id: 'v2', label: '375g · Grip Standard', type: 'Peso', stock: 6 },
      ]),
      is_featured: 1,
      is_best_seller: 1,
      is_new_arrival: 1,
      is_recommended: 1,
      sales_count: 28,
    },
    {
      slug: 'paleta-control-3k-intermedia',
      sku: 'GL-PAL-002',
      name: 'Paleta Precision 3K Control (Muestra)',
      brand: 'Nox',
      category_id: catPaletas,
      subcategory_id: await getSubId(catPaletas, 'intermedias'),
      short_description: 'Formato redondo, punto dulce amplio y excelente maniobrabilidad en defensa.',
      description:
        'Artículo de demostración del catálogo inicial. Diseñada para jugadores intermedios que priorizan precisión, salida de bola controlada y confort articular.',
      price: 245000,
      promo_price: null,
      stock: 18,
      images_json: JSON.stringify(['/images/cat-paletas.jpg']),
      specs_json: JSON.stringify({
        Forma: 'Redonda',
        Balance: 'Medio-Bajo',
        Cara: 'Carbono 3K',
        Núcleo: 'HR3 Core',
        Peso: '360g',
      }),
      variants_json: JSON.stringify([
        { id: 'v1', label: '355g', type: 'Peso', stock: 9 },
        { id: 'v2', label: '365g', type: 'Peso', stock: 9 },
      ]),
      is_featured: 1,
      is_best_seller: 0,
      is_new_arrival: 1,
      is_recommended: 1,
      sales_count: 15,
    },
    {
      slug: 'tubo-pelotas-pro-tour-x3',
      sku: 'GL-PEL-001',
      name: 'Tubo Pelotas Pro Tour Presurizadas x3 (Muestra)',
      brand: 'Head',
      category_id: catPelotas,
      subcategory_id: await getSubId(catPelotas, 'competicion'),
      short_description: 'Fieltro de alta densidad para rebote uniforme en césped sintético rápido.',
      description:
        'Artículo de demostración del catálogo inicial. Tubo presurizado de 3 pelotas homologadas para competición y torneos de club.',
      price: 12900,
      promo_price: 10900,
      stock: 80,
      images_json: JSON.stringify(['/images/cat-pelotas.jpg']),
      specs_json: JSON.stringify({
        Presentación: 'Tubo x 3 unidades',
        Uso: 'Competición / Torneo',
        Presión: 'Alta retención',
      }),
      variants_json: JSON.stringify([
        { id: 'v1', label: 'Tubo Individual (3 pelotas)', type: 'Modelo', stock: 50 },
        { id: 'v2', label: 'Pack x 3 Tubos (9 pelotas)', type: 'Modelo', stock: 30 },
      ]),
      is_featured: 1,
      is_best_seller: 1,
      is_new_arrival: 0,
      is_recommended: 1,
      sales_count: 95,
    },
    {
      slug: 'zapatillas-court-pro-espiga',
      sku: 'GL-ZAP-001',
      name: 'Zapatillas Court Grip Espiga (Muestra)',
      brand: 'Asics',
      category_id: catZapatillas,
      subcategory_id: await getSubId(catZapatillas, 'unisex'),
      short_description: 'Suela espiga de alta tracción, amortiguación en talón y refuerzo lateral.',
      description:
        'Artículo de demostración del catálogo inicial. Calzado específico para pádel con refuerzos anti-torsión para frenadas y cambios de dirección explosivos.',
      price: 198000,
      promo_price: 169000,
      stock: 22,
      images_json: JSON.stringify(['/images/cat-zapatillas.jpg']),
      specs_json: JSON.stringify({
        Suela: 'Espiga / Clay',
        Capellada: 'Mesh respirable + TPU',
        Amortiguación: 'Gel / EVA doble densidad',
      }),
      variants_json: JSON.stringify([
        { id: 'v1', label: 'AR 40 / EU 41', type: 'Talle', stock: 6 },
        { id: 'v2', label: 'AR 41 / EU 42', type: 'Talle', stock: 8 },
        { id: 'v3', label: 'AR 42 / EU 43', type: 'Talle', stock: 8 },
      ]),
      is_featured: 1,
      is_best_seller: 1,
      is_new_arrival: 1,
      is_recommended: 0,
      sales_count: 34,
    },
    {
      slug: 'kit-overgrip-pro-protector',
      sku: 'GL-ACC-001',
      name: 'Kit Overgrip Tacky + Protector Carbono (Muestra)',
      brand: 'Wilson',
      category_id: catAccesorios,
      subcategory_id: await getSubId(catAccesorios, 'grips-y-overgrips'),
      short_description: 'Pack x3 overgrips de máxima absorción más protector transparente rugoso.',
      description:
        'Artículo de demostración del catálogo inicial. Mejora el agarre en condiciones de humedad y protege el marco contra golpes en reja y vidrio.',
      price: 18500,
      promo_price: null,
      stock: 45,
      images_json: JSON.stringify(['/images/cat-accesorios.svg']),
      specs_json: JSON.stringify({
        Contenido: '3 Overgrips + 1 Protector',
        Espesor: '0.6 mm',
        Acabado: 'Adherente microperforado',
      }),
      variants_json: JSON.stringify([
        { id: 'v1', label: 'Blanco / Lima', type: 'Color', stock: 25 },
        { id: 'v2', label: 'Negro / Azul', type: 'Color', stock: 20 },
      ]),
      is_featured: 0,
      is_best_seller: 1,
      is_new_arrival: 0,
      is_recommended: 1,
      sales_count: 62,
    },
    {
      slug: 'paletero-termo-pro-team',
      sku: 'GL-BOL-001',
      name: 'Paletero Térmico Pro Tour 3 Compartimentos (Muestra)',
      brand: 'Babolat',
      category_id: catBolsos,
      subcategory_id: await getSubId(catBolsos, 'paleteros-pro'),
      short_description: 'Capacidad para 4 paletas, compartimento térmico y bolsillo ventilado para calzado.',
      description:
        'Artículo de demostración del catálogo inicial. Estructura semi-rígida con correas acolchadas tipo mochila para traslado cómodo al club.',
      price: 165000,
      promo_price: 142000,
      stock: 11,
      images_json: JSON.stringify(['/images/cat-bolsos.jpg']),
      specs_json: JSON.stringify({
        Capacidad: '55 Litros (hasta 4 paletas)',
        Térmico: 'Sí, aislamiento ThermoGuard',
        Material: 'Poliéster balístico impermeable',
      }),
      variants_json: JSON.stringify([
        { id: 'v1', label: 'Azul Marino / Lima', type: 'Color', stock: 11 },
      ]),
      is_featured: 1,
      is_best_seller: 0,
      is_new_arrival: 1,
      is_recommended: 0,
      sales_count: 19,
    },
    {
      slug: 'conjunto-tecnico-padel-club',
      sku: 'GL-IND-001',
      name: 'Conjunto Técnico Polo + Short DryFit (Muestra)',
      brand: 'Adidas Padel',
      category_id: catIndumentaria,
      subcategory_id: await getSubId(catIndumentaria, 'hombre'),
      short_description: 'Tejido microperforado ultra liviano con ventilación trasera láser.',
      description:
        'Artículo de demostración del catálogo inicial. Indumentaria ergonómica pensada para libertad total de movimiento en bandeja y smash.',
      price: 89000,
      promo_price: null,
      stock: 25,
      images_json: JSON.stringify(['/images/cat-indumentaria.svg']),
      specs_json: JSON.stringify({
        Composición: '92% Poliéster técnico / 8% Elastano',
        Tecnología: 'Secado rápido UPF 50',
      }),
      variants_json: JSON.stringify([
        { id: 'v1', label: 'Talle M', type: 'Talle', stock: 9 },
        { id: 'v2', label: 'Talle L', type: 'Talle', stock: 10 },
        { id: 'v3', label: 'Talle XL', type: 'Talle', stock: 6 },
      ]),
      is_featured: 0,
      is_best_seller: 0,
      is_new_arrival: 1,
      is_recommended: 1,
      sales_count: 14,
    },
    {
      slug: 'cesped-monofilamento-azul-12mm',
      sku: 'GL-CES-001',
      name: 'Césped Sintético Monofilamento WPT Azul 12mm (Muestra)',
      brand: 'Gamerland Infraestructura',
      category_id: catCesped,
      subcategory_id: await getSubId(catCesped, 'monofilamento-pro'),
      short_description: 'Rollo completo 200 m² para cancha profesional 20x10m. Fibra texturizada UV.',
      description:
        'Artículo de demostración del catálogo inicial. Césped sintético profesional de alta densidad con líneas blancas integradas y garantía UV para clubes.',
      price: 4200000,
      promo_price: null,
      stock: 4,
      images_json: JSON.stringify(['/images/cat-cesped.jpg']),
      specs_json: JSON.stringify({
        Altura: '12 mm texturizado',
        Superficie: '200 m² (Cancha 20x10m)',
        Color: 'Azul Torneo Oficial',
      }),
      variants_json: JSON.stringify([
        { id: 'v1', label: 'Kit Cancha Completa (200 m²)', type: 'Modelo', stock: 4 },
      ]),
      is_featured: 1,
      is_best_seller: 0,
      is_new_arrival: 0,
      is_recommended: 0,
      sales_count: 3,
    },
    {
      slug: 'cancha-panoramica-pro-blindex-12mm',
      sku: 'GL-CAN-001',
      name: 'Cancha Panorámica Pro Blindex 12mm + LED (Muestra)',
      brand: 'Gamerland Infraestructura',
      category_id: catCanchas,
      subcategory_id: await getSubId(catCanchas, 'panoramicas'),
      short_description: 'Estructura galvanizada termolacada, vidrios templados 12mm y 8 reflectores LED 200W.',
      description:
        'Artículo de demostración del catálogo inicial. Solución integral para clubes e inversores: incluye estructura metálica completa, vidrios panorámicos sin parantes traseros y torres de iluminación LED.',
      price: 24500000,
      promo_price: 22900000,
      stock: 2,
      images_json: JSON.stringify(['/images/cat-canchas.svg']),
      specs_json: JSON.stringify({
        Dimensiones: '20 x 10 metros oficiales',
        Vidrio: 'Templado 12 mm homologado',
        Iluminación: '8 Proyectores LED 200W IP66',
      }),
      variants_json: JSON.stringify([
        { id: 'v1', label: 'Estructura Azul Marino + Césped Azul', type: 'Color', stock: 2 },
      ]),
      is_featured: 1,
      is_best_seller: 0,
      is_new_arrival: 1,
      is_recommended: 0,
      sales_count: 2,
    },
  ];

  for (const p of sampleProducts) {
    await dbRun(
      `INSERT INTO products (
        slug, sku, name, brand, category_id, subcategory_id, short_description, description,
        price, promo_price, stock, images_json, specs_json, variants_json,
        is_featured, is_best_seller, is_new_arrival, is_recommended, is_active, is_sample, sales_count
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)`,
      [
        p.slug,
        p.sku,
        p.name,
        p.brand,
        p.category_id,
        p.subcategory_id,
        p.short_description,
        p.description,
        p.price,
        p.promo_price,
        p.stock,
        p.images_json,
        p.specs_json,
        p.variants_json,
        p.is_featured,
        p.is_best_seller,
        p.is_new_arrival,
        p.is_recommended,
        p.sales_count,
      ]
    );
  }
}
