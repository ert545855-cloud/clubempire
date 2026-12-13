-- Equipped appearance per company. Ownership uses dynasty.entitlements (gold_frame already lives there).
CREATE TABLE IF NOT EXISTS dynasty.cosmetic_loadouts(
 company_id uuid PRIMARY KEY REFERENCES dynasty.companies(id),
 frame text,name_color text,bubble text,banner text,title text,
 -- label and tier are copied from the achievement when the title is equipped, so chat can show it without a lookup
 title_label text,title_tier text
);
-- Existing gold frame owners keep wearing it.
INSERT INTO dynasty.cosmetic_loadouts(company_id,frame) SELECT company_id,'gold_frame' FROM dynasty.entitlements WHERE sku='gold_frame' ON CONFLICT DO NOTHING;
