// Precalcula el mapa de América Latina como trazos SVG (se corre una vez, no en el navegador).
// Uso: node scripts/build-map.mjs  →  src/lib/map/latam.json
// Datos: world-atlas (Natural Earth, dominio público).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { geoMercator, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import { REGIONS } from '../src/lib/catalog.js';

const require = createRequire(import.meta.url);
const world = JSON.parse(readFileSync(require.resolve('world-atlas/countries-50m.json'), 'utf8'));

const VW = 900, VH = 1100;
let feats = /** @type {any} */ (feature(world, world.objects.countries)).features;
// Francia: separar la Guayana Francesa y las Antillas francesas del territorio europeo
feats = feats.flatMap((f) => {
	if (f.id !== '250') return [f];
	const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
	const fr = [], gf = [], an = [];
	polys.forEach((p) => { const [lon, lat] = p[0][0]; if (lon < -45 && lat < 10) gf.push(p); else if (lon < -50) an.push(p); else fr.push(p); });
	return [
		{ type: 'Feature', id: '250', geometry: { type: 'MultiPolygon', coordinates: fr } },
		{ type: 'Feature', id: 'GUF', geometry: { type: 'MultiPolygon', coordinates: gf } },
		{ type: 'Feature', id: 'FRA-ANT', geometry: { type: 'MultiPolygon', coordinates: an } }
	];
});
const byId = new Map(feats.map((f) => [f.id, f]));
const regionOf = new Map();
REGIONS.forEach((r) => r.ids.forEach((id) => regionOf.set(id, r.id)));

const fitTo = { type: 'FeatureCollection', features: [...REGIONS.flatMap((r) => r.ids.map((id) => byId.get(id)).filter(Boolean)), byId.get('076')] };
const projection = geoMercator().fitExtent([[30, 40], [VW - 30, VH - 30]], /** @type {any} */ (fitTo));
// Redondea a 1 decimal para que el archivo pese poco
const path = geoPath(projection).digits(1);

const regions = {};
for (const r of REGIONS) {
	const fs = r.ids.map((id) => byId.get(id)).filter(Boolean);
	regions[r.id] = { d: fs.map((f) => path(f)).filter(Boolean), bounds: path.bounds({ type: 'FeatureCollection', features: fs }).map((p) => p.map((v) => +v.toFixed(1))) };
}
// Contexto: países que no son de la red (Brasil, EE. UU., etc.), con menos detalle
// y recortados al borde del mapa para que pesen poco.
const world110 = JSON.parse(readFileSync(require.resolve('world-atlas/countries-110m.json'), 'utf8'));
const ctxProj = geoMercator().scale(projection.scale()).translate(projection.translate()).clipExtent([[-60, -60], [VW + 60, VH + 60]]);
const ctxPath = geoPath(ctxProj).digits(1);
const context = /** @type {any} */ (feature(world110, world110.objects.countries)).features
	.filter((f) => !regionOf.has(f.id) && f.id !== '250')
	.map((f) => ctxPath(f)).filter(Boolean);

const out = { vw: VW, vh: VH, k: projection.scale(), t: projection.translate(), regions, context };
mkdirSync(new URL('../src/lib/map/', import.meta.url), { recursive: true });
const json = JSON.stringify(out);
writeFileSync(new URL('../src/lib/map/latam.json', import.meta.url), json);
console.log(`latam.json: ${(json.length / 1024).toFixed(0)} KB · ${context.length} países de contexto`);
