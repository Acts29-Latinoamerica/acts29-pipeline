// PDF sin librerías (texto con Helvetica, A4, marca Acts 29). Se arma en el navegador:
// los datos no salen a ningún servicio externo. Copiado de la maqueta aprobada.

/** @type {Record<string, number>} */
const WIN = { '–': 150, '—': 151, '‘': 145, '’': 146, '“': 147, '”': 148, '…': 133, '•': 149, '€': 128 };
/** @param {string} s */
function pdfStr(s) {
	let o = '';
	for (const ch of String(s)) {
		if (ch === '→') { o += '->'; continue; }
		if (ch === '′') { o += "'"; continue; }
		const c = WIN[ch] ?? ch.charCodeAt(0);
		if (c > 255) { o += '?'; continue; }
		const k = String.fromCharCode(c);
		o += k === '(' || k === ')' || k === '\\' ? '\\' + k : k;
	}
	return o;
}

/**
 * @typedef {{ t: 'h1'|'h2'|'p'|'meta'|'li'|'ol'|'break', s?: string, n?: number }} Block
 * @param {string} fileName @param {string} title @param {string} sub @param {Block[]} blocks
 */
export function downloadPDF(fileName, title, sub, blocks, brand = 'ACTS 29 AMÉRICA LATINA', footer = 'Confidencial · uso interno de Acts 29 América Latina', pageWord = 'Página', ofWord = 'de') {
	const bytes = buildPDF(title, sub, blocks, brand, footer, pageWord, ofWord);
	const a = document.createElement('a');
	a.href = URL.createObjectURL(new Blob([/** @type {BlobPart} */ (bytes)], { type: 'application/pdf' }));
	a.download = fileName;
	document.body.appendChild(a); a.click(); a.remove();
	setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/**
 * Arma el PDF y devuelve sus bytes (para descargarlo o adjuntarlo a un email).
 * @param {string} title @param {string} sub @param {Block[]} blocks
 * @returns {Uint8Array}
 */
export function buildPDF(title, sub, blocks, brand = 'ACTS 29 AMÉRICA LATINA', footer = 'Confidencial · uso interno de Acts 29 América Latina', pageWord = 'Página', ofWord = 'de') {
	const W = 595.28, H = 841.89, M = 54, CW = W - 2 * M;
	/** @type {string[][]} */
	const pages = [];
	/** @type {string[]} */
	let ops = [];
	let y = 0;
	const NAVY = '0 0.149 0.231', GOLD = '0.741 0.584 0.333', INK = '0.12 0.17 0.21', MUTED = '0.38 0.46 0.51';
	const tw = (/** @type {string} */ s, /** @type {number} */ sz, /** @type {boolean} */ b) => String(s).length * sz * (b ? 0.56 : 0.5);
	const wrap = (/** @type {string} */ s, /** @type {number} */ sz, /** @type {boolean} */ b, /** @type {number} */ max) => {
		const out = []; let line = '';
		for (const w of String(s).split(/\s+/)) { const t = line ? line + ' ' + w : w; if (tw(t, sz, b) > max && line) { out.push(line); line = w; } else line = t; }
		if (line) out.push(line);
		return out;
	};
	const txt = (/** @type {number} */ x, /** @type {number} */ yy, /** @type {number} */ sz, /** @type {boolean} */ b, /** @type {string} */ col, /** @type {string} */ s) =>
		ops.push(`BT /${b ? 'F2' : 'F1'} ${sz} Tf ${col} rg ${x.toFixed(2)} ${yy.toFixed(2)} Td (${pdfStr(s)}) Tj ET`);
	const page = (/** @type {boolean} */ first) => {
		ops = []; pages.push(ops);
		if (first) {
			ops.push(`${NAVY} rg 0 ${H - 134} ${W} 134 re f`, `${GOLD} rg 0 ${H - 138} ${W} 4 re f`);
			txt(M, H - 46, 8.5, true, GOLD, brand);
			let yy = H - 78;
			for (const l of wrap(title, 22, true, CW)) { txt(M, yy, 22, true, '1 1 1', l); yy -= 26; }
			txt(M, H - 120, 10, false, '0.84 0.87 0.9', sub);
			y = H - 176;
		} else {
			ops.push(`${NAVY} rg 0 ${H - 30} ${W} 30 re f`);
			txt(M, H - 19, 8, true, GOLD, title.toUpperCase().slice(0, 90));
			y = H - 62;
		}
	};
	const need = (/** @type {number} */ h) => { if (y - h < M + 34) page(false); };
	page(true);
	for (const b of blocks) {
		const s = b.s ?? '';
		if (b.t === 'h1') { need(44); y -= 6; for (const l of wrap(s, 16, true, CW)) { txt(M, y, 16, true, NAVY, l); y -= 20; } ops.push(`${GOLD} rg ${M} ${(y + 11).toFixed(2)} 42 2 re f`); y -= 10; }
		else if (b.t === 'h2') { need(30); y -= 6; txt(M, y, 8.5, true, GOLD, s.toUpperCase()); y -= 15; }
		else if (b.t === 'p' || b.t === 'meta') { const sz = b.t === 'p' ? 10.5 : 9.5; const ls = wrap(s, sz, false, CW); need(ls.length * 14); for (const l of ls) { txt(M, y, sz, false, b.t === 'p' ? INK : MUTED, l); y -= 14; } y -= b.t === 'p' ? 4 : 2; }
		else if (b.t === 'li' || b.t === 'ol') { const ls = wrap(s, 10.5, false, CW - 18); need(ls.length * 14); txt(M + 2, y, 10.5, true, GOLD, b.t === 'ol' ? b.n + '.' : '•'); for (const l of ls) { txt(M + 18, y, 10.5, false, INK, l); y -= 14; } y -= 2; }
		else if (b.t === 'break') page(false);
	}
	pages.forEach((p, i) => { ops = p; txt(M, 26, 7.5, false, MUTED, footer); const pn = `${pageWord} ${i + 1} ${ofWord} ${pages.length}`; txt(W - M - tw(pn, 7.5, false), 26, 7.5, false, MUTED, pn); });
	/** @type {string[]} */
	const objs = [];
	const add = (/** @type {string} */ s) => (objs.push(s), objs.length);
	const cat = add(''), pgs = add('');
	const f1 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
	const f2 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
	const kids = pages.map((p) => {
		const st = p.join('\n');
		const c = add(`<< /Length ${st.length} >>\nstream\n${st}\nendstream`);
		return add(`<< /Type /Page /Parent ${pgs} 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> >> /Contents ${c} 0 R >>`);
	});
	objs[cat - 1] = `<< /Type /Catalog /Pages ${pgs} 0 R >>`;
	objs[pgs - 1] = `<< /Type /Pages /Kids [${kids.map((k) => k + ' 0 R').join(' ')}] /Count ${kids.length} >>`;
	let out = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
	/** @type {number[]} */
	const offs = [];
	objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
	const xref = out.length;
	out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('') +
		`trailer\n<< /Size ${objs.length + 1} /Root ${cat} 0 R /Info << /Title (${pdfStr(title)}) /Producer (Pipeline A29) >> >>\nstartxref\n${xref}\n%%EOF`;
	const bytes = new Uint8Array(out.length);
	for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 255;
	return bytes;
}
