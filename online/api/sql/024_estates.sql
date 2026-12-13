CREATE TABLE dynasty.estates(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 company_id uuid NOT NULL REFERENCES dynasty.companies(id),
 district text NOT NULL CHECK(district IN ('park','centre','marina')),
 land_price bigint NOT NULL CHECK(land_price>0),
 building text CHECK(building IN ('homes','office','mall')),
 build_cost bigint NOT NULL DEFAULT 0,
 hourly_rent bigint NOT NULL DEFAULT 0,
 started_at timestamptz,
 ready_at timestamptz,
 paid_hours bigint NOT NULL DEFAULT 0 CHECK(paid_hours>=0),
 UNIQUE(company_id,district),
 CHECK((building IS NULL AND build_cost=0 AND hourly_rent=0 AND started_at IS NULL AND ready_at IS NULL AND paid_hours=0)
 OR (building IS NOT NULL AND build_cost>0 AND hourly_rent>0 AND started_at IS NOT NULL AND ready_at IS NOT NULL AND ready_at>started_at))
);
ALTER TABLE dynasty.estates ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON dynasty.estates FROM PUBLIC;
