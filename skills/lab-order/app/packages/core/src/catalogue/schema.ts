/** Migrations, applied in order. PRAGMA user_version tracks the last one applied. */
export const MIGRATIONS: string[] = [
  `
  CREATE TABLE suppliers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    domain TEXT NOT NULL,
    config_path TEXT,
    login_required INTEGER NOT NULL DEFAULT 0,
    contracted INTEGER NOT NULL DEFAULT 0,
    delivery_json TEXT NOT NULL DEFAULT '{}'
  );
  CREATE TABLE products (
    id INTEGER PRIMARY KEY,
    supplier_id TEXT NOT NULL REFERENCES suppliers(id),
    product_code TEXT NOT NULL,
    name TEXT NOT NULL,
    brand TEXT,
    category TEXT,
    item_key TEXT,
    pack_milli INTEGER NOT NULL,
    pack_dim TEXT NOT NULL CHECK (pack_dim IN ('count','volume','mass')),
    unit_label TEXT,
    hazard_class TEXT,
    hazardous INTEGER NOT NULL DEFAULT 0,
    sds_url TEXT,
    page_url TEXT,
    discontinued INTEGER NOT NULL DEFAULT 0,
    UNIQUE (supplier_id, product_code)
  );
  CREATE TABLE prices (
    id INTEGER PRIMARY KEY,
    product_id INTEGER NOT NULL REFERENCES products(id),
    price_pence INTEGER NOT NULL,
    vat_code TEXT NOT NULL DEFAULT 'S',
    stock TEXT NOT NULL DEFAULT 'unknown' CHECK (stock IN ('in','low','out','unknown')),
    lead_time_days INTEGER,
    seen_at TEXT NOT NULL,
    source_url TEXT
  );
  CREATE INDEX prices_by_product ON prices(product_id, seen_at);
  CREATE TABLE match_groups (
    group_key TEXT NOT NULL,
    product_id INTEGER NOT NULL REFERENCES products(id),
    confidence TEXT NOT NULL CHECK (confidence IN ('same','check','unsure')),
    confirmed INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (group_key, product_id)
  );
  CREATE TABLE lists (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    source_path TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE list_lines (
    id INTEGER PRIMARY KEY,
    list_id INTEGER NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
    line_no INTEGER NOT NULL,
    description TEXT NOT NULL,
    qty_milli INTEGER NOT NULL,
    qty_dim TEXT NOT NULL,
    needed_by TEXT,
    budget_code TEXT,
    department TEXT,
    notes TEXT,
    chosen_product_id INTEGER REFERENCES products(id),
    chosen_packs INTEGER,
    chosen_price_pence INTEGER,
    order_id INTEGER REFERENCES orders(id)
  );
  CREATE TABLE orders (
    id INTEGER PRIMARY KEY,
    list_id INTEGER NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
    supplier_id TEXT NOT NULL REFERENCES suppliers(id),
    status TEXT NOT NULL CHECK (status IN ('planned','sheet ready','entered','submitted','received')),
    requisition_number TEXT,
    po_number TEXT,
    goods_pence INTEGER NOT NULL DEFAULT 0,
    delivery_pence INTEGER NOT NULL DEFAULT 0,
    surcharge_pence INTEGER NOT NULL DEFAULT 0,
    vat_pence INTEGER NOT NULL DEFAULT 0,
    total_pence INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );
  CREATE TABLE run_log (
    id INTEGER PRIMARY KEY,
    ts TEXT NOT NULL,
    job TEXT NOT NULL,
    url TEXT,
    action TEXT NOT NULL,
    result TEXT
  );
  `,
];

MIGRATIONS.push(`
  CREATE TABLE review_queue (
    id INTEGER PRIMARY KEY,
    created_at TEXT NOT NULL,
    list_id INTEGER,
    line_no INTEGER,
    supplier_id TEXT,
    item_key TEXT,
    reason TEXT NOT NULL,
    detail TEXT NOT NULL,
    raw_json TEXT,
    resolved INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE lookups (
    item_key TEXT NOT NULL,
    supplier_id TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('found','not_found','login_required','failed')),
    checked_at TEXT NOT NULL,
    pages INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (item_key, supplier_id)
  );
`);

// 3: allow "blocked" lookups (bot checks, sites the browser refuses)
MIGRATIONS.push(`
  CREATE TABLE lookups_new (
    item_key TEXT NOT NULL,
    supplier_id TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('found','not_found','login_required','blocked','failed')),
    checked_at TEXT NOT NULL,
    pages INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (item_key, supplier_id)
  );
  INSERT INTO lookups_new SELECT item_key, supplier_id, status, checked_at, pages FROM lookups;
  DROP TABLE lookups;
  ALTER TABLE lookups_new RENAME TO lookups;
`);

// 4: the technician's decisions on lines
MIGRATIONS.push(`
  CREATE TABLE line_decisions (
    list_id INTEGER NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
    line_no INTEGER NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('choose','not_this','confirm_match','accept_price','set_aside','restricted_ok','ignore_free_delivery')),
    value_json TEXT NOT NULL DEFAULT '{}',
    decided_at TEXT NOT NULL,
    PRIMARY KEY (list_id, line_no, kind)
  );
`);

// 5: product photos
MIGRATIONS.push(`ALTER TABLE products ADD COLUMN image_url TEXT;`);

// 6: lengths (tubing, wire, tape sold by the metre): widen the pack_dim check. SQLite can't alter a CHECK, so rebuild the table.
MIGRATIONS.push(`
  CREATE TABLE products_new (
    id INTEGER PRIMARY KEY,
    supplier_id TEXT NOT NULL REFERENCES suppliers(id),
    product_code TEXT NOT NULL,
    name TEXT NOT NULL,
    brand TEXT,
    category TEXT,
    item_key TEXT,
    pack_milli INTEGER NOT NULL,
    pack_dim TEXT NOT NULL CHECK (pack_dim IN ('count','volume','mass','length')),
    unit_label TEXT,
    hazard_class TEXT,
    hazardous INTEGER NOT NULL DEFAULT 0,
    sds_url TEXT,
    page_url TEXT,
    discontinued INTEGER NOT NULL DEFAULT 0,
    image_url TEXT,
    UNIQUE (supplier_id, product_code)
  );
  INSERT INTO products_new (id, supplier_id, product_code, name, brand, category, item_key, pack_milli, pack_dim, unit_label, hazard_class, hazardous, sds_url, page_url, discontinued, image_url)
    SELECT id, supplier_id, product_code, name, brand, category, item_key, pack_milli, pack_dim, unit_label, hazard_class, hazardous, sds_url, page_url, discontinued, image_url FROM products;
  DROP TABLE products;
  ALTER TABLE products_new RENAME TO products;
`);
