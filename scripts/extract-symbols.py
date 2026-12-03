"""Extrait les symboles SVG (icônes, mascottes) des maquettes client, vendeur et administration."""
import json, pathlib, re
root = pathlib.Path(__file__).resolve().parents[2]
src = (root / 'PorcHub Clients.dc.html').read_text()
found = re.findall(r'<symbol id="([\w-]+)" viewBox="([^"]+)">(.*?)</symbol>', src, re.S)
data = {k: {'viewBox': v, 'body': b} for k, v, b in found}
# La maquette vendeur ajoute quelques icônes ; en cas de doublon, celle du client est gardée.
# Puis l'administration, pour ses icônes propres (grille, poubelle, téléchargement…).
for name in ['PorcHub Vendeurs.dc.html', 'PorcHub Admin.dc.html', 'PorcHub Admin 2.dc.html', 'PorcHub Admin 3.dc.html']:
    for k, v, b in re.findall(r'<symbol id="([\w-]+)" viewBox="([^"]+)">(.*?)</symbol>', (root / name).read_text(), re.S):
        data.setdefault(k, {'viewBox': v, 'body': b})
out = root / 'app/src/ui/symbols.generated.ts'
out.write_text('// Généré par scripts/extract-symbols.py. Ne pas modifier à la main.\nexport const SYMBOLS = '
    + json.dumps(data, ensure_ascii=False, indent=1) + ' as const;\n')
print(len(data), 'symboles')
