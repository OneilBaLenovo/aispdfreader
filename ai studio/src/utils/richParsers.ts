import JSZip from 'jszip';
import * as XLSX from 'xlsx';

export interface RichPptxParagraph {
  text: string;
  bullet?: boolean;
  align?: 'left' | 'center' | 'right' | 'justify';
  fontSizePt?: number;
  bold?: boolean;
  italic?: boolean;
  colorHex?: string;
}

export interface RichPptxElement {
  id: string;
  kind: 'text' | 'image' | 'shape';
  /** Percentage coordinates relative to slide width/height (0..100) */
  xPct: number;
  yPct: number;
  wPct: number;
  hPct: number;
  fillHex?: string;
  borderHex?: string;
  imageUrl?: string;
  paragraphs?: RichPptxParagraph[];
  valign?: 'top' | 'middle' | 'bottom';
  rotationDeg?: number;
}

export interface RichPptxSlide {
  number: number;
  backgroundHex: string;
  elements: RichPptxElement[];
  notes: string;
  title: string;
}

export interface RichPptxDeck {
  aspectRatio: number; // width / height, e.g. 16/9 or 4/3
  slideWidthEmu: number;
  slideHeightEmu: number;
  slides: RichPptxSlide[];
}

export interface RichEpubChapter {
  index: number;
  title: string;
  html: string;
  href: string;
}

export interface RichEpubBook {
  title: string;
  author: string;
  coverUrl?: string;
  chapters: RichEpubChapter[];
}

const MIME_BY_EXT: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  bmp: 'image/bmp',
  tif: 'image/tiff',
  tiff: 'image/tiff',
};

function safeDecode(path: string): string {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

function normalizeZipPath(baseDir: string, relativePath: string): string {
  const combined = relativePath.startsWith('/')
    ? relativePath.slice(1)
    : `${baseDir}${relativePath}`;
  const parts: string[] = [];
  for (const part of combined.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') parts.pop();
    else parts.push(part);
  }
  return parts.join('/');
}

function getSolidFillColor(el: Element | null | undefined): string | undefined {
  if (!el) return undefined;
  const solid = el.getElementsByTagNameNS('*', 'solidFill')[0];
  if (!solid) return undefined;
  const srgb = solid.getElementsByTagNameNS('*', 'srgbClr')[0];
  if (srgb) {
    const val = srgb.getAttribute('val');
    if (val && /^[0-9A-Fa-f]{6}$/.test(val)) return `#${val}`;
  }
  const sys = solid.getElementsByTagNameNS('*', 'sysClr')[0];
  if (sys) {
    const last = sys.getAttribute('lastClr');
    if (last && /^[0-9A-Fa-f]{6}$/.test(last)) return `#${last}`;
  }
  return undefined;
}

function parseRelsMap(relsXml: string): Map<string, string> {
  const map = new Map<string, string>();
  const parser = new DOMParser();
  const doc = parser.parseFromString(relsXml, 'application/xml');
  const rels = Array.from(doc.getElementsByTagName('Relationship'));
  for (const r of rels) {
    const id = r.getAttribute('Id');
    const target = r.getAttribute('Target');
    if (id && target) map.set(id, target);
  }
  return map;
}

async function zipEntryToDataUrl(zip: JSZip, path: string): Promise<string | undefined> {
  const entry = zip.file(path);
  if (!entry) return undefined;
  const ext = path.split('.').pop()?.toLowerCase() || '';
  const mime = MIME_BY_EXT[ext] || 'application/octet-stream';
  const base64 = await entry.async('base64');
  return `data:${mime};base64,${base64}`;
}

/**
 * Full-fidelity PPTX slide parser: extracts exact slide aspect ratio, background colors,
 * positioned shapes, typography, bold/italic/color runs, bullets, embedded images, and speaker notes.
 */
export async function parsePptxRich(bytes: ArrayBuffer): Promise<RichPptxDeck> {
  const zip = await JSZip.loadAsync(bytes.slice(0));
  const parser = new DOMParser();

  // Default 16:9 widescreen dimensions in EMU
  let slideW = 12192000;
  let slideH = 6858000;
  const presFile = zip.file('ppt/presentation.xml');
  if (presFile) {
    const presXml = await presFile.async('string');
    const presDoc = parser.parseFromString(presXml, 'application/xml');
    const sldSz = presDoc.getElementsByTagNameNS('*', 'sldSz')[0];
    if (sldSz) {
      const cx = parseInt(sldSz.getAttribute('cx') || '', 10);
      const cy = parseInt(sldSz.getAttribute('cy') || '', 10);
      if (cx > 0 && cy > 0) {
        slideW = cx;
        slideH = cy;
      }
    }
  }

  // Order slides using presentation.xml sldIdLst + rels when available
  let slideFiles: string[] = [];
  const presRelsFile = zip.file('ppt/_rels/presentation.xml.rels');
  if (presFile && presRelsFile) {
    const presXml = await presFile.async('string');
    const presDoc = parser.parseFromString(presXml, 'application/xml');
    const presRelsMap = parseRelsMap(await presRelsFile.async('string'));
    const sldIds = Array.from(presDoc.getElementsByTagNameNS('*', 'sldId'));
    for (const sldId of sldIds) {
      const rId =
        sldId.getAttribute('r:id') ||
        sldId.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
      const target = rId ? presRelsMap.get(rId) : undefined;
      if (target) {
        const resolved = normalizeZipPath('ppt/', target);
        if (zip.files[resolved]) slideFiles.push(resolved);
      }
    }
  }
  if (slideFiles.length === 0) {
    slideFiles = Object.keys(zip.files)
      .filter((p) => /^ppt\/slides\/slide\d+\.xml$/i.test(p))
      .sort((a, b) => {
        const na = parseInt(a.match(/slide(\d+)/i)?.[1] || '0', 10);
        const nb = parseInt(b.match(/slide(\d+)/i)?.[1] || '0', 10);
        return na - nb;
      });
  }

  const mediaCache = new Map<string, string | undefined>();
  const getMediaUrl = async (path: string) => {
    if (mediaCache.has(path)) return mediaCache.get(path);
    const url = await zipEntryToDataUrl(zip, path);
    mediaCache.set(path, url);
    return url;
  };

  const slides: RichPptxSlide[] = [];

  for (let i = 0; i < slideFiles.length; i++) {
    const slidePath = slideFiles[i];
    const slideName = slidePath.split('/').pop() || `slide${i + 1}.xml`;
    const slideXml = await zip.files[slidePath].async('string');
    const xmlDoc = parser.parseFromString(slideXml, 'application/xml');

    // Load relationships for embedded images & speaker notes
    const relsPath = `ppt/slides/_rels/${slideName}.rels`;
    const relsFile = zip.file(relsPath);
    const relsMap = relsFile ? parseRelsMap(await relsFile.async('string')) : new Map<string, string>();

    // Slide background color
    const bgEl = xmlDoc.getElementsByTagNameNS('*', 'bg')[0];
    const backgroundHex = getSolidFillColor(bgEl) || '#FFFFFF';

    const elements: RichPptxElement[] = [];
    const spTree = xmlDoc.getElementsByTagNameNS('*', 'spTree')[0];
    const collectNodes = (parent: Element | undefined): Element[] => {
      if (!parent) return [];
      const out: Element[] = [];
      for (const child of Array.from(parent.children)) {
        if (child.localName === 'grpSp') {
          out.push(...collectNodes(child));
        } else {
          out.push(child);
        }
      }
      return out;
    };
    const children = collectNodes(spTree);

    let firstHeading = '';

    for (let j = 0; j < children.length; j++) {
      const node = children[j];
      const localName = node.localName;
      if (localName === 'graphicFrame') {
        const tbl = node.getElementsByTagNameNS('*', 'tbl')[0];
        if (!tbl) continue;
        const xfrmG = node.getElementsByTagNameNS('*', 'xfrm')[0];
        const offG = xfrmG?.getElementsByTagNameNS('*', 'off')[0];
        const extG = xfrmG?.getElementsByTagNameNS('*', 'ext')[0];
        const gx = parseInt(offG?.getAttribute('x') || '0', 10);
        const gy = parseInt(offG?.getAttribute('y') || '0', 10);
        const gw = parseInt(extG?.getAttribute('cx') || '0', 10);
        const gh = parseInt(extG?.getAttribute('cy') || '0', 10);
        if (gw <= 0 || gh <= 0) continue;
        const tableRows = Array.from(tbl.getElementsByTagNameNS('*', 'tr'));
        const tableParas: RichPptxParagraph[] = tableRows
          .map((tr) => {
            const cells = Array.from(tr.getElementsByTagNameNS('*', 'tc')).map((tc) =>
              Array.from(tc.getElementsByTagNameNS('*', 't'))
                .map((t) => (t.textContent || '').trim())
                .filter(Boolean)
                .join(' ')
            );
            return { text: cells.filter(Boolean).join('  |  '), fontSizePt: 12 };
          })
          .filter((p) => p.text.trim().length > 0);
        if (tableParas.length > 0) {
          if (!firstHeading) firstHeading = tableParas[0].text;
          elements.push({
            id: `tbl-${i}-${j}`,
            kind: 'text',
            xPct: (gx / slideW) * 100,
            yPct: (gy / slideH) * 100,
            wPct: (gw / slideW) * 100,
            hPct: (gh / slideH) * 100,
            borderHex: '#D0D5DD',
            paragraphs: tableParas,
            valign: 'top',
          });
        }
        continue;
      }
      if (localName !== 'sp' && localName !== 'pic') continue;

      const xfrm = node.getElementsByTagNameNS('*', 'xfrm')[0];
      const off = xfrm?.getElementsByTagNameNS('*', 'off')[0];
      const ext = xfrm?.getElementsByTagNameNS('*', 'ext')[0];
      const x = parseInt(off?.getAttribute('x') || '0', 10);
      const y = parseInt(off?.getAttribute('y') || '0', 10);
      const w = parseInt(ext?.getAttribute('cx') || '0', 10);
      const h = parseInt(ext?.getAttribute('cy') || '0', 10);

      // Skip zero-sized shapes
      if (w <= 0 || h <= 0) continue;

      const xPct = (x / slideW) * 100;
      const yPct = (y / slideH) * 100;
      const wPct = (w / slideW) * 100;
      const hPct = (h / slideH) * 100;
      const rotAttr = xfrm?.getAttribute('rot');
      const rotationDeg = rotAttr ? Math.round(parseInt(rotAttr, 10) / 60000) : 0;

      if (localName === 'pic') {
        const blip = node.getElementsByTagNameNS('*', 'blip')[0];
        const embedId = blip?.getAttribute('r:embed') || blip?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed');
        if (embedId && relsMap.has(embedId)) {
          const target = relsMap.get(embedId)!;
          const imgPath = normalizeZipPath('ppt/slides/', target);
          const imageUrl = await getMediaUrl(imgPath);
          if (imageUrl) {
            elements.push({
              id: `pic-${i}-${j}`,
              kind: 'image',
              xPct,
              yPct,
              wPct,
              hPct,
              imageUrl,
              rotationDeg,
            });
          }
        }
        continue;
      }

      // Text / shape element
      const spPr = node.getElementsByTagNameNS('*', 'spPr')[0];
      const fillHex = spPr ? getSolidFillColor(spPr) : undefined;
      const ln = spPr?.getElementsByTagNameNS('*', 'ln')[0];
      const borderHex = ln ? getSolidFillColor(ln) : undefined;

      const bodyPr = node.getElementsByTagNameNS('*', 'bodyPr')[0];
      const anchor = bodyPr?.getAttribute('anchor');
      const valign = anchor === 'ctr' ? 'middle' : anchor === 'b' ? 'bottom' : 'top';

      const txBody = node.getElementsByTagNameNS('*', 'txBody')[0];
      const pNodes = txBody ? Array.from(txBody.getElementsByTagNameNS('*', 'p')) : [];
      const paragraphs: RichPptxParagraph[] = [];

      for (const pNode of pNodes) {
        const pPr = pNode.getElementsByTagNameNS('*', 'pPr')[0];
        const algn = pPr?.getAttribute('algn');
        const align: RichPptxParagraph['align'] =
          algn === 'ctr' ? 'center' : algn === 'r' ? 'right' : algn === 'just' ? 'justify' : 'left';
        const hasBullet =
          Boolean(pPr?.getElementsByTagNameNS('*', 'buChar')[0]) ||
          Boolean(pPr?.getElementsByTagNameNS('*', 'buAutoNum')[0]);

        const runs = Array.from(pNode.getElementsByTagNameNS('*', 'r'));
        let fullLine = '';
        let fontSizePt: number | undefined;
        let bold = false;
        let italic = false;
        let colorHex: string | undefined;

        for (const r of runs) {
          const rPr = r.getElementsByTagNameNS('*', 'rPr')[0];
          const t = r.getElementsByTagNameNS('*', 't')[0];
          const str = t?.textContent || '';
          fullLine += str;
          if (rPr && str.trim()) {
            const sz = parseInt(rPr.getAttribute('sz') || '', 10);
            if (!fontSizePt && sz > 0) fontSizePt = sz / 100;
            if (rPr.getAttribute('b') === '1') bold = true;
            if (rPr.getAttribute('i') === '1') italic = true;
            if (!colorHex) colorHex = getSolidFillColor(rPr);
          }
        }

        if (fullLine.trim()) {
          paragraphs.push({
            text: fullLine,
            bullet: hasBullet,
            align,
            fontSizePt,
            bold,
            italic,
            colorHex,
          });
          if (!firstHeading) firstHeading = fullLine.trim();
        }
      }

      if (paragraphs.length > 0 || fillHex || borderHex) {
        elements.push({
          id: `sp-${i}-${j}`,
          kind: paragraphs.length > 0 ? 'text' : 'shape',
          xPct,
          yPct,
          wPct,
          hPct,
          fillHex,
          borderHex,
          paragraphs,
          valign,
          rotationDeg,
        });
      }
    }

    // Speaker notes resolved via slide relationship XML
    let notes = '';
    const notesTarget = Array.from(relsMap.values()).find((t) => /notesSlide/i.test(t));
    const notesPath = notesTarget ? normalizeZipPath('ppt/slides/', notesTarget) : '';
    const notesFile = notesPath ? zip.file(notesPath) : null;
    if (notesFile) {
      const notesXml = await notesFile.async('string');
      const notesDoc = parser.parseFromString(notesXml, 'application/xml');
      const textNodes = Array.from(notesDoc.getElementsByTagNameNS('*', 't'));
      notes = textNodes
        .map((n) => (n.textContent || '').trim())
        .filter((t) => t && !/^\d+$/.test(t))
        .join(' ');
    }

    slides.push({
      number: i + 1,
      backgroundHex,
      elements,
      notes,
      title: firstHeading || `Slide ${i + 1}`,
    });
  }

  return {
    aspectRatio: slideW / slideH,
    slideWidthEmu: slideW,
    slideHeightEmu: slideH,
    slides,
  };
}

/**
 * Full-fidelity EPUB parser: extracts book metadata, cover image, ordered spine chapters,
 * and converts embedded chapter images into data URLs for safe DOMParser React rendering.
 */
export async function parseEpubRich(bytes: ArrayBuffer): Promise<RichEpubBook> {
  const zip = await JSZip.loadAsync(bytes.slice(0));
  const parser = new DOMParser();

  let opfPath = '';
  const containerFile = zip.file('META-INF/container.xml');
  if (containerFile) {
    const cXml = await containerFile.async('string');
    const cDoc = parser.parseFromString(cXml, 'application/xml');
    opfPath = cDoc.getElementsByTagName('rootfile')[0]?.getAttribute('full-path') || '';
  }

  let title = 'E-Book';
  let author = 'Unknown Author';
  let coverUrl: string | undefined;
  const chapterPaths: { path: string; titleHint: string }[] = [];

  if (opfPath && zip.file(opfPath)) {
    const opfXml = await zip.file(opfPath)!.async('string');
    const opfDoc = parser.parseFromString(opfXml, 'application/xml');
    const baseDir = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/') + 1) : '';

    title =
      opfDoc.getElementsByTagNameNS('*', 'title')[0]?.textContent?.trim() ||
      opfDoc.querySelector('title')?.textContent?.trim() ||
      title;
    author =
      opfDoc.getElementsByTagNameNS('*', 'creator')[0]?.textContent?.trim() ||
      opfDoc.querySelector('creator')?.textContent?.trim() ||
      author;

    const manifest = new Map<string, { href: string; mediaType: string; properties: string }>();
    Array.from(opfDoc.getElementsByTagName('item')).forEach((el) => {
      const id = el.getAttribute('id');
      const href = el.getAttribute('href');
      if (id && href) {
        manifest.set(id, {
          href,
          mediaType: el.getAttribute('media-type') || '',
          properties: el.getAttribute('properties') || '',
        });
      }
    });

    // Resolve cover image
    const coverMeta = Array.from(opfDoc.getElementsByTagName('meta')).find(
      (m) => m.getAttribute('name') === 'cover'
    );
    const coverId = coverMeta?.getAttribute('content');
    const coverItem =
      (coverId && manifest.get(coverId)) ||
      Array.from(manifest.values()).find((m) => m.properties.includes('cover-image'));
    if (coverItem) {
      const coverPath = normalizeZipPath(baseDir, safeDecode(coverItem.href));
      coverUrl = await zipEntryToDataUrl(zip, coverPath);
    }

    Array.from(opfDoc.getElementsByTagName('itemref')).forEach((el, idx) => {
      const idref = el.getAttribute('idref');
      const item = idref ? manifest.get(idref) : undefined;
      if (item && /html|xhtml|xml/i.test(item.mediaType || item.href)) {
        chapterPaths.push({
          path: normalizeZipPath(baseDir, safeDecode(item.href)),
          titleHint: `Chapter ${idx + 1}`,
        });
      }
    });
  }

  if (chapterPaths.length === 0) {
    Object.keys(zip.files)
      .filter((k) => /\.(xhtml|html|htm)$/i.test(k))
      .sort()
      .forEach((p, idx) => chapterPaths.push({ path: p, titleHint: `Chapter ${idx + 1}` }));
  }

  const chapters: RichEpubChapter[] = [];
  for (let i = 0; i < Math.min(chapterPaths.length, 60); i++) {
    const entry = zip.file(chapterPaths[i].path);
    if (!entry) continue;
    const rawHtml = await entry.async('string');
    const doc = parser.parseFromString(rawHtml, 'text/html');
    const chapterDir = chapterPaths[i].path.includes('/')
      ? chapterPaths[i].path.slice(0, chapterPaths[i].path.lastIndexOf('/') + 1)
      : '';

    // Inline embedded images as data URLs
    const imgs = Array.from(doc.querySelectorAll('img'));
    for (const img of imgs) {
      const src = img.getAttribute('src');
      if (src && !/^data:|^https?:/i.test(src)) {
        const imgPath = normalizeZipPath(chapterDir, safeDecode(src));
        const dataUrl = await zipEntryToDataUrl(zip, imgPath);
        if (dataUrl) img.setAttribute('src', dataUrl);
      }
    }

    const bodyHtml = doc.body?.innerHTML || '';
    const textLen = (doc.body?.textContent || '').trim().length;
    if (textLen === 0 && imgs.length === 0) continue;

    const heading =
      doc.querySelector('h1, h2, h3')?.textContent?.trim() || chapterPaths[i].titleHint;

    chapters.push({
      index: chapters.length + 1,
      title: heading,
      html: bodyHtml,
      href: chapterPaths[i].path,
    });
  }

  return { title, author, coverUrl, chapters };
}

/** Extract real cell formula map keyed by `${sheetIdx}:${row}:${col}` from an Excel/ODS workbook */
export function extractSpreadsheetFormulas(bytes: ArrayBuffer): Record<string, string> {
  const wb = XLSX.read(bytes.slice(0), { type: 'array', cellFormula: true });
  const map: Record<string, string> = {};
  wb.SheetNames.forEach((name, sIdx) => {
    const ws = wb.Sheets[name];
    const ref = ws['!ref'];
    if (!ref) return;
    const range = XLSX.utils.decode_range(ref);
    const maxCols = Math.min(range.e.c + 1, 40);
    const maxRows = Math.min(range.e.r + 1, 500);
    for (let r = 0; r < maxRows; r++) {
      for (let c = 0; c < maxCols; c++) {
        const cell = ws[XLSX.utils.encode_cell({ r, c })];
        if (cell?.f) {
          map[`${sIdx}:${r}:${c + 1}`] = `=${cell.f}`;
        }
      }
    }
  });
  return map;
}

/** Convert column index (0-based) to Excel column letter (A, B, ..., Z, AA) */
export function colIndexToLetter(idx: number): string {
  return XLSX.utils.encode_col(idx);
}
