#!/usr/bin/env python3
"""Makes the phone models migration from data/models.txt (brand<TAB>model|model|...)."""
import sys
from pathlib import Path

def q(s: str) -> str:
    return "'" + s.replace("'", "''") + "'"

lines = [l for l in Path(__file__).resolve().parent.parent.joinpath('data/models.txt').read_text().splitlines() if l.strip()]
rows = ',\n  '.join(f"({q(b)}, {i}, {q(m)})" for i, (b, m) in enumerate((l.split('\t') for l in lines), 1))
sys.stdout.write(f"""-- Phone brands and models. Made by scripts/build_models_sql.py from data/models.txt.
-- Safe to run again.
with src (brand, ord, models) as (values
  {rows}
), b as (
  insert into brands (name, sort_order) select brand, ord from src
  on conflict (name) do update set sort_order = excluded.sort_order
  returning id, name
)
insert into models (brand_id, name, sort_order)
select b.id, m.name, m.ord
  from src
  join b on b.name = src.brand
  cross join lateral unnest(string_to_array(src.models, '|')) with ordinality as m (name, ord)
on conflict (brand_id, name) do nothing;
""")
