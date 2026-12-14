-- Pack studio: card packs become live-editable offers (price, rating range, timed sales, limits).
-- The four existing packs are seeded with their current values, so nothing changes for players until an admin edits them.
CREATE TABLE dynasty.pack_offers(
 key text PRIMARY KEY CHECK(key ~ '^[a-z][a-z0-9_]{2,31}$'),
 name text NOT NULL CHECK(char_length(name) BETWEEN 2 AND 40),
 tier text NOT NULL CHECK(tier IN('standard','epic','mythic','legendary')),
 min_rating int NOT NULL CHECK(min_rating BETWEEN 40 AND 99),
 max_rating int NOT NULL CHECK(max_rating BETWEEN 40 AND 99),
 cost bigint NOT NULL CHECK(cost BETWEEN 10000 AND 100000000000),
 sale_pct int NOT NULL DEFAULT 0 CHECK(sale_pct BETWEEN 0 AND 90),
 sale_ends_at timestamptz,
 starts_at timestamptz,
 ends_at timestamptz,
 daily_limit int CHECK(daily_limit BETWEEN 1 AND 100),
 active boolean NOT NULL DEFAULT true,
 featured boolean NOT NULL DEFAULT false,
 sort_order int NOT NULL DEFAULT 0 CHECK(sort_order BETWEEN -1000 AND 1000),
 description text NOT NULL DEFAULT '' CHECK(char_length(description)<=160),
 updated_by uuid REFERENCES dynasty.users(id),
 updated_at timestamptz NOT NULL DEFAULT now(),
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(min_rating<=max_rating),
 CHECK(ends_at IS NULL OR starts_at IS NULL OR ends_at>starts_at)
);
INSERT INTO dynasty.pack_offers(key,name,tier,min_rating,max_rating,cost,sort_order) VALUES
 ('standard','Standart','standard',55,69,500000,10),
 ('epic','Epik','epic',75,84,3500000,20),
 ('mythic','Destansı','mythic',85,94,8500000,30),
 ('legendary','Efsanevi','legendary',95,99,20000000,40)
ON CONFLICT(key) DO NOTHING;
CREATE INDEX IF NOT EXISTS market_orders_pack_day ON dynasty.market_orders(company_id,created_at) WHERE sku LIKE 'pack:%';
ALTER TABLE dynasty.pack_offers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON dynasty.pack_offers FROM PUBLIC;
