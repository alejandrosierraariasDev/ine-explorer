#!/usr/bin/env python3
"""Añade a public/data/cruce/indicadores.json la renta neta media por persona (ECV, tabla 9947) y la tasa de paro
media anual (EPA, tabla 65334) de las 17 comunidades autónomas, Ceuta y Melilla, descargadas de la API del INE."""
import json, re, urllib.request, unicodedata
API = 'https://servicios.ine.es/wstempus/js/ES/DATOS_TABLA/'
def get(t, n): return json.load(urllib.request.urlopen(f'{API}{t}?nult={n}', timeout=60))
def slug(s): return re.sub(r'[^a-z]+', '-', unicodedata.normalize('NFD', s).encode('ascii', 'ignore').decode().lower()).strip('-')
FIX = {'Asturias, Principado de': 'Asturias (Principado de)', 'Balears, Illes': 'Balears (Illes)', 'Madrid, Comunidad de': 'Madrid (Comunidad de)', 'Murcia, Región de': 'Murcia (Región de)', 'Navarra, Comunidad Foral de': 'Navarra (Comunidad Foral de)', 'Rioja, La': 'Rioja (La)', 'Castilla - La Mancha': 'Castilla-La Mancha'}
def terr(raw): return FIX.get(raw, raw)
renta, paro = {}, {}
for s in get(9947, 8):
    m = re.fullmatch(r'(.+)\. Renta neta media por persona\. Total\. Base 2013\.\s*', s['Nombre'])
    if m and not m.group(1).startswith('Total Nacional'):
        renta[terr(m.group(1))] = {str(d['Anyo']): d['Valor'] for d in s['Data']}
for s in get(65334, 40):
    m = re.fullmatch(r'Tasa de paro de la población\. Ambos sexos\. (.+)\. Total\.\s*', s['Nombre'])
    if m and not m.group(1).startswith('Total Nacional'):
        by = {}
        for d in s['Data']: by.setdefault(d['Anyo'], []).append(d['Valor'])
        paro[terr(m.group(1))] = {str(y): round(sum(v) / 4, 2) for y, v in by.items() if len(v) == 4}
assert len(renta) == 19 and len(paro) == 19, (len(renta), len(paro))
def block(nombre, unidad, fuente, data):
    return {'nombre': nombre, 'unidad': unidad, 'fuente': fuente,
            'territorios': {slug(k): {'nombre': k, 'datos': v} for k, v in sorted(data.items())}}
path = 'public/data/cruce/indicadores.json'
doc = json.load(open(path))
doc['indicadores']['renta-neta-media-persona'] = block('Renta neta media por persona', '€', 'INE – Encuesta de Condiciones de Vida (https://www.ine.es/jaxiT3/Tabla.htm?t=9947)', renta)
doc['indicadores']['tasa-paro'] = block('Tasa de paro (media anual)', '%', 'INE – Encuesta de Población Activa (https://www.ine.es/jaxiT3/Tabla.htm?t=65334)', paro)
out = json.dumps(doc, ensure_ascii=False, indent=2)
open(path, 'w').write(out + '\n')
