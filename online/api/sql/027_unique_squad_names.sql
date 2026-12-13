-- Squads were generated from a pool of 192 names, so many clubs ended up with two players of the same name.
-- Give every second (third, ...) player with the same name in a club a new fictional name from the larger pool.
WITH f(n) AS (SELECT ARRAY['Arven','Talin','Miran','Lior','Kaven','Neris','Daren','Evin','Soren','Rivan','Leyan','Varen','Ilan','Toren','Marek','Arel','Corin','Davor','Emir','Faren','Galen','Halvar','Iven','Joren','Kasim','Lucan','Matteo','Nolan','Orin','Pavel','Quill','Rafe','Sander','Tarek','Ulric','Vito','Wren','Yaren','Zeno','Alper','Bora','Cenk','Deniz','Efe','Kerem','Onur','Selim','Tuna']),
     l(n) AS (SELECT ARRAY['Ashgrove','Brannoc','Calderon','Dunmere','Estrava','Falkner','Grisol','Halden','Iskander','Jarvell','Korvan','Lindqvist','Morrow','Navarre','Orlov','Pellan','Quarry','Ravelli','Stroud','Tamsin','Ustren','Valdane','Wexley','Yarrow','Zoltan','Akdora','Balkar','Cevher','Durmaz','Erkoç','Gürel','Kılavuz','Ormancı','Sarıtaş','Tekin','Yamaçlı']),
     d AS (SELECT id,row_number() OVER (PARTITION BY club_id,name ORDER BY id) AS rn,(hashtext(id::text)::bigint & 2147483647) AS h FROM dynasty.athletes)
UPDATE dynasty.athletes a
SET name=f.n[1+(d.h%array_length(f.n,1))]||' '||l.n[1+((d.h/97)%array_length(l.n,1))]
FROM d,f,l
WHERE d.id=a.id AND d.rn>1;
