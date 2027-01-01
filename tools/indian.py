"""Calculate src/data/indian.txt from the recipes and ingredient values next to this file.

Run: python3 tools/indian.py
Values per 100 g = sum of raw ingredients / cooked weight. Oil is what is eaten, not what is in the pan.
"""
from pathlib import Path

HERE = Path(__file__).parent
MEAT = set("mutton lamb lambg chicken chickenskin pork porkfat beef duckskin liver prawn driedfish carp catfish catfishw "
           "trout hilsa kingfish spmackerel sardine anchovy tuna".split())


def rows(name):
    for line in (HERE / name).read_text(encoding="utf-8").splitlines():
        if line.strip() and not line.startswith("# "):
            yield [c.strip() for c in line.split("|")]


def number(v):
    return f"{v:.1f}".rstrip("0").rstrip(".") if v < 99.95 else str(round(v))


values = {c[0]: [float(v) for v in c[1].split()] for c in rows("ingredients.txt")}
out = ["# Regional Indian dishes. Calculated by tools/indian.py from tools/indian-recipes.txt: edit that, not this."]
region = ""
for cols in rows("indian-recipes.txt"):
    if cols[0].startswith("## "):
        region = cols[0][3:]
        out.append("## " + region)
        continue
    name, aliases, diet, servings, cooked, recipe = cols
    parts = recipe.split()
    items = list(zip(parts[::2], map(float, parts[1::2])))
    used = {k for k, _ in items}
    expected = "n" if used & MEAT else "e" if used & {"egg", "noodles"} else "v"
    assert diet == expected, f"{name}: marked {diet}, ingredients say {expected}"
    per100 = [sum(values[k][i] * g for k, g in items) / float(cooked) for i in range(5)]
    nutrition = " ".join([str(round(per100[0])), *map(number, per100[1:])])
    out.append(" | ".join([name, aliases, region, diet, nutrition, servings]))
(HERE.parent / "src/data/indian.txt").write_text("\n".join(out) + "\n", encoding="utf-8")
print(sum("|" in line for line in out), "dishes")
