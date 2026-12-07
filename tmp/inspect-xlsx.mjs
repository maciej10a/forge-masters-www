import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

function unesc(s) {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

export function loadWorkbook(xlsxPath, extractDir) {
  fs.rmSync(extractDir, { recursive: true, force: true });
  execSync(
    `powershell -NoProfile -Command "$ProgressPreference='SilentlyContinue'; Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::ExtractToDirectory('${xlsxPath.replace(/'/g, "''")}', '${extractDir.replace(/'/g, "''")}')"`,
  );
  const wbXml = fs.readFileSync(path.join(extractDir, 'xl/workbook.xml'), 'utf8');
  const relsXml = fs.readFileSync(path.join(extractDir, 'xl/_rels/workbook.xml.rels'), 'utf8');
  const ssPath = path.join(extractDir, 'xl/sharedStrings.xml');
  const shared = [];
  if (fs.existsSync(ssPath)) {
    const ssXml = fs.readFileSync(ssPath, 'utf8');
    for (const m of ssXml.matchAll(/<si>([\s\S]*?)<\/si>/g)) {
      const texts = [...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(x => x[1]);
      shared.push(unesc(texts.join('')));
    }
  }
  const relMap = {};
  for (const m of relsXml.matchAll(/<Relationship\b([^>]+)\/?>/g)) {
    const id = m[1].match(/Id="([^"]+)"/)?.[1];
    const target = m[1].match(/Target="([^"]+)"/)?.[1];
    if (id && target) relMap[id] = target.replace(/^\/?xl\//, '');
  }
  const sheets = new Map();
  for (const m of wbXml.matchAll(/<sheet\b([^>]+)\/?>/g)) {
    const attrs = m[1];
    const name = unesc(attrs.match(/name="([^"]+)"/)?.[1] || '');
    const state = attrs.match(/state="([^"]+)"/)?.[1] || 'visible';
    const rid = attrs.match(/r:id="([^"]+)"/)?.[1];
    const xmlPath = path.join(extractDir, 'xl', relMap[rid]);
    const xml = fs.readFileSync(xmlPath, 'utf8');
    const cells = new Map();
    const rows = new Map();
    for (const cm of xml.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const cAttrs = cm[1];
      const inner = cm[2] || '';
      const refMatch = cAttrs.match(/r="([A-Z]+)(\d+)"/);
      if (!refMatch) continue;
      const col = refMatch[1];
      const rowNum = Number(refMatch[2]);
      const ref = col + rowNum;
      const type = cAttrs.match(/t="([^"]+)"/)?.[1] || '';
      const fMatch = inner.match(/<f([^>]*)(?:\/>|>([\s\S]*?)<\/f>)/);
      const vMatch = inner.match(/<v>([\s\S]*?)<\/v>/);
      const isMatch = inner.match(/<is>([\s\S]*?)<\/is>/);
      let val = '';
      if (type === 's' && vMatch) {
        val = shared[Number(vMatch[1])] ?? '';
      } else if (type === 'inlineStr' && isMatch) {
        val = unesc([...isMatch[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(x => x[1]).join(''));
      } else if (type === 'b' && vMatch) {
        val = vMatch[1] === '1';
      } else if (type === 'str' || type === 'e') {
        val = vMatch ? unesc(vMatch[1]) : '';
      } else if (vMatch) {
        const n = Number(vMatch[1]);
        val = Number.isNaN(n) ? unesc(vMatch[1]) : n;
      }
      const formula = fMatch && fMatch[2] ? unesc(fMatch[2]) : (fMatch ? '(shared)' : '');
      const cell = { ref, col, rowNum, type, val, formula };
      cells.set(ref, cell);
      if (!rows.has(rowNum)) rows.set(rowNum, {});
      rows.get(rowNum)[col] = cell;
    }
    sheets.set(name, { name, state, cells, rows });
  }
  return sheets;
}

function valOf(sheet, ref) {
  return sheet?.cells.get(ref)?.val ?? '';
}

function rowValues(rowObj, cols) {
  if (!rowObj) return {};
  const out = {};
  for (const c of cols) {
    if (rowObj[c] && rowObj[c].val !== '') out[c] = rowObj[c].val;
  }
  return out;
}

export function inspectWorkbook(xlsxPath, extractDir) {
  const sheets = loadWorkbook(xlsxPath, extractDir);
  const formulaErrors = {};
  let totalErrors = 0;
  for (const [name, sheet] of sheets) {
    const errs = [];
    for (const c of sheet.cells.values()) {
      if (c.type === 'e' || (typeof c.val === 'string' && /^#(REF|NAME|VALUE|DIV\/0|N\/A|NUM|ERROR)[!?]/.test(c.val))) {
        errs.push(`${c.ref}=${c.val}`);
      }
    }
    formulaErrors[name] = errs;
    totalErrors += errs.length;
  }

  const zg = sheets.get('Zasoby graczy');
  const hw = sheets.get('Historia wpisów');
  const hp = sheets.get('Historia parametrów');
  const ba = sheets.get('Błędne aktualizacje');
  const pl = sheets.get('Panel lidera');
  const gpw = sheets.get('Gotowość przed wojną');
  const tz = sheets.get('Trendy zasobów');

  const hwMaxRow = Math.max(0, ...hw.rows.keys());
  const hwNewRows = [];
  for (let r = 356; r <= hwMaxRow; r++) {
    const row = rowValues(hw.rows.get(r), ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I']);
    if (Object.keys(row).length) hwNewRows.push({ row: r, ...row });
  }

  const hpMaxRow = Math.max(0, ...hp.rows.keys());
  const hpNewRows = [];
  for (let r = 41; r <= hpMaxRow; r++) {
    const row = rowValues(hp.rows.get(r), ['A', 'B', 'C', 'D', 'E', 'F', 'G']);
    if (Object.keys(row).length) hpNewRows.push({ row: r, ...row });
  }

  const baRows = [];
  for (const r of [...ba.rows.keys()].sort((a, b) => a - b)) {
    const row = rowValues(ba.rows.get(r), ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']);
    if (Object.keys(row).length) baRows.push({ row: r, ...row });
  }

  const g29 = String(valOf(pl, 'G29'));
  const summary = {
    sheetCount: sheets.size,
    totalFormulaErrors: totalErrors,
    formulaErrorsBySheet: Object.fromEntries(Object.entries(formulaErrors).filter(([, v]) => v.length > 0)),
    zasobyGraczy: {
      row52_zielony191: {
        A: valOf(zg, 'A52'), B: valOf(zg, 'B52'), C: valOf(zg, 'C52'), D: valOf(zg, 'D52'),
        E: valOf(zg, 'E52'), F: valOf(zg, 'F52'), G: valOf(zg, 'G52'), H: valOf(zg, 'H52'),
        I: valOf(zg, 'I52'), J: valOf(zg, 'J52'), K: valOf(zg, 'K52'), L: valOf(zg, 'L52'),
        M: valOf(zg, 'M52'), N: valOf(zg, 'N52'), P: valOf(zg, 'P52'), Q: valOf(zg, 'Q52'),
        R: valOf(zg, 'R52'), W: valOf(zg, 'W52'), X: valOf(zg, 'X52'), Y: valOf(zg, 'Y52'),
        AA: valOf(zg, 'AA52'), AB: valOf(zg, 'AB52'), AC: valOf(zg, 'AC52'), AD: valOf(zg, 'AD52'),
        AE: valOf(zg, 'AE52'),
      },
      row55_RAZEM: {
        C: valOf(zg, 'C55'), E: valOf(zg, 'E55'), K: valOf(zg, 'K55'), P: valOf(zg, 'P55'),
        W: valOf(zg, 'W55'), X: valOf(zg, 'X55'), Y: valOf(zg, 'Y55'),
      },
    },
    historiaWpisow: { maxRow: hwMaxRow, newRowsAfter355: hwNewRows },
    historiaParametrow: { maxRow: hpMaxRow, newRowsAfter40: hpNewRows },
    bledneAktualizacje: { nonEmptyCount: baRows.length, newRowsAfter2: baRows.filter(x => x.row > 2) },
    panelLidera: {
      G5: valOf(pl, 'G5'),
      D8: valOf(pl, 'D8'),
      E8: valOf(pl, 'E8'),
      D12: valOf(pl, 'D12'),
      B22: valOf(pl, 'B22'),
      zielony191InG29: g29.includes('zielony191'),
      J109: valOf(pl, 'J109'),
      K109: valOf(pl, 'K109'),
      J57: valOf(pl, 'J57'),
      C60: valOf(pl, 'C60'),
      H21: valOf(pl, 'H21'),
    },
    gotowoscPrzedWojna: {
      C10: valOf(gpw, 'C10'),
      D10: valOf(gpw, 'D10'),
      E10: valOf(gpw, 'E10'),
      H12: valOf(gpw, 'H12'),
      row62_zielony191: rowValues(gpw.rows.get(62), ['B', 'C', 'D', 'E', 'F', 'G']),
    },
    trendyZasobow: {
      R5: valOf(tz, 'R5'),
      F194_F201: [194, 195, 196, 197, 198, 199, 200, 201].map(r => valOf(tz, 'F' + r)),
    },
  };
  return summary;
}

if (process.argv[1] && import.meta.url === 'file:///' + process.argv[1].replace(/\\/g, '/')) {
  const xlsx = process.argv[2] || 'tmp/kopia-prd-before.xlsx';
  const dir = process.argv[3] || 'tmp/xlsx_inspect';
  console.log(JSON.stringify(inspectWorkbook(xlsx, dir), null, 2));
}
