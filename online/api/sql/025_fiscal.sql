ALTER TABLE dynasty.company_finances
 ADD COLUMN fiscal_start timestamptz NOT NULL DEFAULT now(),
 ADD COLUMN tax_fraction smallint NOT NULL DEFAULT 0 CHECK(tax_fraction BETWEEN 0 AND 99),
 ADD COLUMN recovery_at timestamptz;
ALTER TABLE dynasty.bank_loans ADD COLUMN restructured_at timestamptz;

-- Read-only ranking valuation, matching the completed-minute bands in fiscal.ts.
CREATE FUNCTION dynasty.projected_cash(f dynasty.company_finances, at_time timestamptz)
RETURNS bigint LANGUAGE sql STABLE AS $$
 WITH elapsed AS (
  SELECT greatest(0,floor(extract(epoch FROM (at_time-f.last_settled_at))/60))::bigint AS n
 ), bands AS (
  SELECT i,n,
    greatest(0,least(n,ceil(extract(epoch FROM (f.fiscal_start+i*interval '168 hours'-f.last_settled_at))/60)::bigint)) AS lo,
    CASE WHEN i=6 THEN n ELSE greatest(0,least(n,ceil(extract(epoch FROM (f.fiscal_start+(i+1)*interval '168 hours'-f.last_settled_at))/60)::bigint)) END AS hi,
    (f.expense_per_min*i+50)/100 AS extra
  FROM elapsed CROSS JOIN generate_series(0,6) i
 ), costs AS (
  SELECT sum((hi-lo)*extra) AS inflation,
   floor((sum((hi-lo)*greatest(0,f.income_per_min-f.expense_per_min-extra))*8+f.tax_fraction)/100) AS tax
  FROM bands
 ), rents AS (
  SELECT coalesce(sum(greatest(0,floor(extract(epoch FROM (at_time-ready_at))/3600)::bigint-paid_hours)*hourly_rent),0) AS rent
  FROM dynasty.estates WHERE company_id=f.company_id AND ready_at IS NOT NULL
 )
 SELECT (f.cash-f.debt+n*(f.income_per_min-f.expense_per_min)+rent-inflation-tax)::bigint
 FROM elapsed,costs,rents
$$;
