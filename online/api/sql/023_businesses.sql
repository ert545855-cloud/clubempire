CREATE TABLE dynasty.businesses(
 company_id uuid NOT NULL REFERENCES dynasty.companies(id),
 sector text NOT NULL CHECK(sector IN ('restaurant','hotel','factory','media')),
 level smallint NOT NULL CHECK(level BETWEEN 1 AND 3),
 invested bigint NOT NULL CHECK(invested>0),
 revenue bigint NOT NULL CHECK(revenue>0),
 costs bigint NOT NULL CHECK(costs>=0 AND costs<revenue),
 PRIMARY KEY(company_id,sector)
);
ALTER TABLE dynasty.businesses ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON dynasty.businesses FROM PUBLIC;
