/// <reference types="@sveltejs/kit" />
/// <reference no-default-lib="true"/>
/// <reference lib="esnext" />
/// <reference lib="webworker" />
// App instalable (17b, paso 6). Solo guarda en el teléfono los archivos de la app (código, estilos,
// logos), nunca páginas ni datos: las fichas y evaluaciones son confidenciales y siempre se piden
// al servidor. Sin conexión, muestra un aviso en lugar de la pantalla de error del navegador.
import { immutable, assets } from '$app/manifest';
import { version } from '$app/env';
import { self as sw } from '$app/service-worker';

const CACHE = `app-${version ?? 'dev'}`;
const ruta = (/** @type {string} */ p) => '/' + p.replace(/^\/+/, '');
const ARCHIVOS = [...immutable.map((x) => ruta(x.path)), ...assets.map((x) => ruta(x.path)).filter((f) => !f.endsWith('robots.txt'))];
const PROPIOS = new Set(ARCHIVOS);

sw.addEventListener('install', (e) => {
	e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS)).then(() => sw.skipWaiting()));
});

sw.addEventListener('activate', (e) => {
	e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => sw.clients.claim()));
});

const SIN_CONEXION = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#00263B"><title>Sin conexión · Pipeline A29</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#00263B;color:#F0F0E8;font:16px/1.5 Montserrat,system-ui,sans-serif;padding:24px;box-sizing:border-box}main{max-width:360px;text-align:center}img{width:72px;height:72px}h1{font-size:22px;margin:16px 0 8px}p{color:#B8C4CC;margin:0 0 6px}button{margin-top:18px;background:#BD9555;color:#00263B;border:0;border-radius:999px;padding:12px 22px;font:700 15px Montserrat,system-ui,sans-serif;min-height:44px;cursor:pointer}</style></head>
<body><main><img src="/iconos/icono-192.png" alt=""><h1>Sin conexión</h1><p>La app necesita internet para mostrar los datos de la red.</p><p lang="en">You're offline. The app needs internet to show network data.</p><button onclick="location.reload()">Reintentar · Retry</button></main></body></html>`;

sw.addEventListener('fetch', (e) => {
	const req = e.request;
	if (req.method !== 'GET') return;
	const url = new URL(req.url);
	if (url.origin !== sw.location.origin) return;
	// archivos de la app: desde el teléfono, más rápido
	if (PROPIOS.has(url.pathname)) {
		e.respondWith(caches.match(url.pathname).then((r) => r ?? fetch(req)));
		return;
	}
	// páginas: siempre del servidor; si no hay conexión, el aviso
	if (req.mode === 'navigate') {
		e.respondWith(fetch(req).catch(() => new Response(SIN_CONEXION, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })));
	}
});
