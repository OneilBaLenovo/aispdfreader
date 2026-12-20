import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';
import mammoth from 'mammoth';
import * as XLSX from 'xlsx';
import JSZip from 'jszip';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import type {
  DocItem,
  DocPageContent,
  InkColorKey,
  SlideData,
  SpreadsheetData,
  VectorAnnotation,
} from '../types';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorkerUrl;

const INK_RGB: Record<InkColorKey, [number, number, number]> = {
  indigo: [61 / 255, 71 / 255, 133 / 255],
  charcoal: [23 / 255, 25 / 255, 31 / 255],
  crimson: [180 / 255, 35 / 255, 24 / 255],
  forest: [21 / 255, 115 / 255, 71 / 255],
  amber: [181 / 255, 71 / 255, 8 / 255],
  highlight: [234 / 255, 179 / 255, 8 / 255],
};

const INK_HEX_EXPORT: Record<InkColorKey, string> = {
  indigo: '#3D4785',
  charcoal: '#17191F',
  crimson: '#B42318',
  forest: '#157347',
  amber: '#B54708',
  highlight: '#EAB308',
};

/**
 * Download/export a file.
 *
 * Android:
 * Creates the file in the app cache and opens Android's native
 * share interface so the user can save it to Downloads or another location.
 *
 * Web:
 * Uses the browser's normal download mechanism.
 */
export async function triggerDownload(
  data: Blob | Uint8Array | ArrayBuffer | string,
  filename: string,
  mimeType = 'application/octet-stream'
): Promise<void> {
  let blob: Blob;

  if (data instanceof Blob) {
    blob = data;
  } else if (data instanceof Uint8Array) {
    const copy = new Uint8Array(data.byteLength);
    copy.set(data);
    blob = new Blob([copy], { type: mimeType });
  } else if (data instanceof ArrayBuffer) {
    blob = new Blob([data.slice(0)], { type: mimeType });
  } else {
    blob = new Blob([data], { type: mimeType });
  }

  // Native Android export
  if (
    Capacitor.isNativePlatform() &&
    Capacitor.getPlatform() === 'android'
  ) {
    try {
      const safeFilename = filename.replace(/[\\/:*?"<>|]/g, '_');

      const bytes = new Uint8Array(await blob.arrayBuffer());

      // Convert file bytes to Base64 in chunks to avoid stack limits.
      let binary = '';
      const chunkSize = 0x8000;

      for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode(
          ...bytes.subarray(i, Math.min(i + chunkSize, bytes.length))
        );
      }

      const base64 = btoa(binary);

      // Temporarily save the file inside the app's cache.
      const result = await Filesystem.writeFile({
        path: `exports/${safeFilename}`,
        data: base64,
        directory: Directory.Cache,
        recursive: true,
      });

      if (!result.uri) {
        throw new Error('Unable to create exported file URI.');
      }

      // Open Android's native sharing interface.
      await Share.share({
        title: safeFilename,
        text: `Exported from Docura: ${safeFilename}`,
        url: result.uri,
        dialogTitle: 'Save or share your document',
      });

      return;
    } catch (error) {
      console.error('[Docura] Android export failed:', error);
      throw error;
    }
  }

  // Browser download fallback
  const url = URL.createObjectURL(blob);

  const a = document.createElement('a');
  a.href = url;
  a.download = filename;

  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);

  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Load a PDF with pdf.js (always clone buffer so pdf.js worker can't detach caller copy) */
export async function loadPdfDocument(bytes: ArrayBuffer) {
  const copy = new Uint8Array(bytes.slice(0));
  return pdfjsLib.getDocument({ data: copy }).promise;
}

/** Extract real text across PDF pages (up to maxPages for speed) */
export async function extractPdfText(
  bytes: ArrayBuffer,
  maxPages = 40
): Promise<{
  pageCount: number;
  pages: { page: number; text: string }[];
  fullText: string;
}> {
  const pdf = await loadPdfDocument(bytes);

  try {
    const limit = Math.min(pdf.numPages, maxPages);
    const pages: { page: number; text: string }[] = [];

    for (let i = 1; i <= limit; i++) {
      const page = await pdf.getPage(i);
      const tc = await page.getTextContent();

      const text = tc.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();

      pages.push({ page: i, text });
    }

    return {
      pageCount: pdf.numPages,
      pages,
      fullText: pages.map((p) => `--- Page ${p.page} ---\n${p.text}`).join('\n\n'),
    };
  } finally {
    pdf.cleanup().catch(() => {});
  }
}

/** Parse real .docx file into safe HTML and plain text */
export async function parseDocxFile(
  bytes: ArrayBuffer
): Promise<{
  html: string;
  text: string;
}> {
  const options = {
    convertImage: mammoth.images.imgElement(async (image) => {
      const base64 = await image.read('base64');
      return { src: `data:${image.contentType};base64,${base64}` };
    }),
  };

  const [htmlRes, textRes] = await Promise.all([
    mammoth.convertToHtml({ arrayBuffer: bytes.slice(0) }, options),
    mammoth.extractRawText({ arrayBuffer: bytes.slice(0) }),
  ]);

  return {
    html: htmlRes.value || '',
    text: textRes.value || '',
  };
}

/** Parse real .xlsx / .xls / .csv file into DOCURA SpreadsheetData + plain text */
export function parseSpreadsheetFile(
  bytes: ArrayBuffer
): {
  spreadsheet: SpreadsheetData;
  plainText: string;
  totalSheets: number;
} {
  const wb = XLSX.read(bytes.slice(0), {
    type: 'array',
    cellFormula: true,
  });

  const sheets = wb.SheetNames.map((name) => {
    const ws = wb.Sheets[name];
    const ref = ws['!ref'];

    const range = ref
      ? XLSX.utils.decode_range(ref)
      : { s: { r: 0, c: 0 }, e: { r: 0, c: 0 } };

    const maxCols = Math.min(range.e.c + 1, 40);
    const maxRows = Math.min(range.e.r + 1, 500);

    const headers: string[] = [''];

    for (let c = 0; c < maxCols; c++) {
      const colLetter = XLSX.utils.encode_col(c);
      const firstCell = ws[XLSX.utils.encode_cell({ r: 0, c })];
      const headerLabel =
        firstCell?.v !== undefined ? String(firstCell.v) : '';

      headers.push(
        headerLabel ? `${colLetter} · ${headerLabel}` : colLetter
      );
    }

    const rows: string[][] = [];
    let formulaCell = 'A1';
    let formulaPreview = '';

    for (let r = 0; r < maxRows; r++) {
      const rowArr: string[] = [String(r + 1)];

      for (let c = 0; c < maxCols; c++) {
        const addr = XLSX.utils.encode_cell({ r, c });
        const cell = ws[addr];

        if (cell?.f && !formulaPreview) {
          formulaCell = addr;
          formulaPreview = `=${cell.f}`;
        }

        rowArr.push(
          cell?.w !== undefined
            ? String(cell.w)
            : cell?.v !== undefined
              ? String(cell.v)
              : ''
        );
      }

      rows.push(rowArr);
    }

    if (!formulaPreview) {
      const firstVal = rows[0]?.[1] || '';
      formulaPreview = firstVal || '(Empty sheet)';
    }

    return {
      name,
      formulaCell,
      formulaPreview,
      headers,
      rows,
    };
  });

  const plainText = wb.SheetNames.map((name) => {
    const ws = wb.Sheets[name];
    return `Sheet: ${name}\n${XLSX.utils.sheet_to_csv(ws)}`;
  }).join('\n\n');

  return {
    spreadsheet: { sheets },
    plainText,
    totalSheets: sheets.length,
  };
}

/** Convert edited rows/spreadsheet back into a real downloadable .xlsx binary */
export function exportSpreadsheetToXlsx(doc: DocItem): Uint8Array {
  const wb = XLSX.utils.book_new();
  const sheets = doc.spreadsheet?.sheets || [];

  if (sheets.length === 0) {
    const ws = XLSX.utils.aoa_to_sheet([
      [doc.name],
      [doc.editedText || doc.rawText || ''],
    ]);

    XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
  } else {
    for (const s of sheets) {
      const aoa = s.rows.map((r) => r.slice(1));
      const ws = XLSX.utils.aoa_to_sheet(aoa);

      XLSX.utils.book_append_sheet(
        wb,
        ws,
        s.name.slice(0, 31) || 'Sheet'
      );
    }
  }

  const out = XLSX.write(wb, {
    type: 'array',
    bookType: 'xlsx',
  });

  return new Uint8Array(out as ArrayBuffer);
}

/** Parse real .pptx slides using JSZip + XML text extraction */
export async function parsePptxFile(
  bytes: ArrayBuffer
): Promise<{
  slides: SlideData[];
  plainText: string;
}> {
  const zip = await JSZip.loadAsync(bytes.slice(0));

  const slideFiles = Object.keys(zip.files)
    .filter((p) => /^ppt\/slides\/slide\d+\.xml$/i.test(p))
    .sort((a, b) => {
      const na = parseInt(a.match(/\d+/)?.[0] || '0', 10);
      const nb = parseInt(b.match(/\d+/)?.[0] || '0', 10);
      return na - nb;
    });

  const parser = new DOMParser();
  const slides: SlideData[] = [];

  for (let i = 0; i < slideFiles.length; i++) {
    const xml = await zip.files[slideFiles[i]].async('string');
    const xmlDoc = parser.parseFromString(xml, 'application/xml');

    const nodes = Array.from(xmlDoc.getElementsByTagNameNS('*', 't'));
    const texts = nodes
      .map((n) => (n.textContent || '').trim())
      .filter(Boolean);

    const title = texts[0] || `Slide ${i + 1}`;
    const subtitle = texts.slice(1, 14).join(' • ') || 'Slide content';

    slides.push({
      number: i + 1,
      title,
      subtitle,
      footer: `Slide ${i + 1} of ${slideFiles.length}`,
    });
  }

  return {
    slides:
      slides.length > 0
        ? slides
        : [
            {
              number: 1,
              title: 'Presentation',
              subtitle: 'No readable text elements found on slides.',
              footer: 'Slide 1 of 1',
            },
          ],
    plainText: slides
      .map((s) => `Slide ${s.number}: ${s.title}\n${s.subtitle}`)
      .join('\n\n'),
  };
}

/** Parse real .epub chapters using JSZip + container.xml / OPF spine */
export async function parseEpubFile(
  bytes: ArrayBuffer
): Promise<{
  pages: DocPageContent[];
  plainText: string;
}> {
  const zip = await JSZip.loadAsync(bytes.slice(0));
  const parser = new DOMParser();

  let opfPath = '';
  const containerFile = zip.file('META-INF/container.xml');

  if (containerFile) {
    const containerXml = await containerFile.async('string');
    const cDoc = parser.parseFromString(containerXml, 'application/xml');
    const rootfile = cDoc.getElementsByTagName('rootfile')[0];

    opfPath = rootfile?.getAttribute('full-path') || '';
  }

  const chapterPaths: string[] = [];

  if (opfPath && zip.file(opfPath)) {
    const opfXml = await zip.file(opfPath)!.async('string');
    const opfDoc = parser.parseFromString(opfXml, 'application/xml');

    const baseDir = opfPath.includes('/')
      ? opfPath.slice(0, opfPath.lastIndexOf('/') + 1)
      : '';

    const manifest = new Map<string, string>();

    Array.from(opfDoc.getElementsByTagName('item')).forEach((el) => {
      const id = el.getAttribute('id');
      const href = el.getAttribute('href');

      if (id && href) {
        manifest.set(id, href);
      }
    });

    Array.from(opfDoc.getElementsByTagName('itemref')).forEach((el) => {
      const idref = el.getAttribute('idref');
      const href = idref ? manifest.get(idref) : undefined;

      if (href) {
        let decoded = baseDir + href;

        try {
          decoded = decodeURIComponent(decoded);
        } catch {
          // Keep raw path when filename contains a literal '%'
        }

        chapterPaths.push(decoded);
      }
    });
  }

  if (chapterPaths.length === 0) {
    Object.keys(zip.files)
      .filter((k) => /\.(xhtml|html|htm)$/i.test(k))
      .sort()
      .forEach((k) => chapterPaths.push(k));
  }

  const pages: DocPageContent[] = [];

  for (let i = 0; i < Math.min(chapterPaths.length, 60); i++) {
    const entry = zip.file(chapterPaths[i]);
    if (!entry) continue;

    const html = await entry.async('string');
    const doc = parser.parseFromString(html, 'text/html');

    const heading =
      doc.querySelector('h1, h2, h3')?.textContent?.trim() ||
      `Chapter ${i + 1}`;

    const paras = Array.from(doc.querySelectorAll('p, li'))
      .map((el) => (el.textContent || '').trim())
      .filter((t) => t.length > 0);

    const body =
      paras.length > 0
        ? paras.slice(0, 40)
        : [
            (doc.body?.textContent || '')
              .replace(/\s+/g, ' ')
              .trim(),
          ].filter(Boolean);

    if (body.length === 0) continue;

    pages.push({
      sectionLabel: `CHAPTER ${String(i + 1).padStart(2, '0')}`,
      heading,
      body,
      footerNote: `Section ${i + 1}`,
    });
  }

  return {
    pages:
      pages.length > 0
        ? pages
        : [
            {
              sectionLabel: 'EPUB',
              heading: 'Book Content',
              body: [
                'No readable chapter text found inside this EPUB archive.',
              ],
            },
          ],
    plainText: pages
      .map((p) => `${p.heading}\n\n${p.body.join('\n\n')}`)
      .join('\n\n---\n\n'),
  };
}

/** List entries inside a real .zip archive */
export async function listZipEntries(
  bytes: ArrayBuffer
): Promise<{ path: string; size: number; isDir: boolean }[]> {
  const zip = await JSZip.loadAsync(bytes.slice(0));
  const entries: { path: string; size: number; isDir: boolean }[] = [];

  for (const [path, file] of Object.entries(zip.files)) {
    const raw = (
      file as unknown as {
        _data?: { uncompressedSize?: number };
      }
    )._data;

    entries.push({
      path,
      size: file.dir ? 0 : raw?.uncompressedSize ?? 0,
      isDir: file.dir,
    });
  }

  return entries.sort((a, b) => a.path.localeCompare(b.path));
}

export async function extractZipEntryBytes(
  bytes: ArrayBuffer,
  entryPath: string
): Promise<Uint8Array> {
  const zip = await JSZip.loadAsync(bytes.slice(0));
  const f = zip.file(entryPath);

  if (!f) {
    throw new Error('Entry not found in archive');
  }

  return f.async('uint8array');
}

export async function createZipFromEntries(
  files: { name: string; data: Uint8Array | string }[]
): Promise<Uint8Array> {
  const zip = new JSZip();

  for (const f of files) {
    zip.file(f.name, f.data);
  }

  return zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
  });
}

/** Parse a user page range string like "1-3, 5" into 0-based unique page indices */
export function parsePageRange(
  input: string,
  totalPages: number
): number[] {
  const result = new Set<number>();
  const parts = input.split(/[,\s]+/).filter(Boolean);

  for (const part of parts) {
    const m = part.match(/^(\d+)(?:-(\d+))?$/);
    if (!m) continue;

    const start = Math.max(1, parseInt(m[1], 10));
    const end = m[2]
      ? Math.min(totalPages, parseInt(m[2], 10))
      : start;

    const lo = Math.min(start, end);
    const hi = Math.max(start, end);

    for (let p = lo; p <= hi && p <= totalPages; p++) {
      result.add(p - 1);
    }
  }

  return Array.from(result).sort((a, b) => a - b);
}

/** Clean text so pdf-lib StandardFonts (WinAnsi) won't throw on emoji/unsupported glyphs */
function winAnsiSafe(str: string): string {
  return str
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u2022/g, '*')
    .replace(/\u00D7/g, 'x')
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, ' ');
}

function wrapLines(text: string, maxChars = 76): string[] {
  const lines: string[] = [];

  for (const rawLine of winAnsiSafe(text).split('\n')) {
    if (!rawLine.trim()) {
      lines.push('');
      continue;
    }

    const words = rawLine.split(/\s+/);
    let current = '';

    for (const w of words) {
      if (!current) {
        current = w;
      } else if (current.length + 1 + w.length <= maxChars) {
        current += ' ' + w;
      } else {
        lines.push(current);
        current = w;
      }
    }

    if (current) {
      lines.push(current);
    }
  }

  return lines;
}

export function getDocPlainText(doc: DocItem): string {
  if (doc.editedText !== undefined) return doc.editedText;
  if (doc.rawText) return doc.rawText;

  if (doc.pages && doc.pages.length > 0) {
    return doc.pages
      .map((p) => {
        const parts = [`${p.sectionLabel}\n${p.heading}`, ...p.body];

        if (p.bullets?.length) {
          parts.push(p.bullets.map((b) => `• ${b}`).join('\n'));
        }

        return parts.join('\n\n');
      })
      .join('\n\n---\n\n');
  }

  if (doc.spreadsheet) {
    return doc.spreadsheet.sheets
      .map(
        (s) =>
          `Sheet: ${s.name}\n` +
          s.rows.map((r) => r.slice(1).join('\t')).join('\n')
      )
      .join('\n\n');
  }

  if (doc.slides) {
    return doc.slides
      .map((s) => `Slide ${s.number}: ${s.title}\n${s.subtitle}`)
      .join('\n\n');
  }

  return `${doc.name}\nFormat: ${doc.ext}\nAuthor: ${doc.author}\nSize: ${doc.sizeLabel}`;
}

/** Build a genuine PDFDocument for any DOCURA item */
export async function buildPdfDocumentForItem(
  doc: DocItem,
  sourceBytes?: ArrayBuffer | null
): Promise<PDFDocument> {
  if (doc.category === 'pdf' && sourceBytes) {
    try {
      return await PDFDocument.load(sourceBytes.slice(0), {
        ignoreEncryption: true,
      });
    } catch {
      // Fall through to fresh generated PDF if bytes were unparseable
    }
  }

  const pdfDoc = await PDFDocument.create();

  pdfDoc.setTitle(doc.name);
  pdfDoc.setAuthor(doc.author || 'DOCURA');

  if (doc.category === 'images' && sourceBytes) {
    try {
      const u8 = new Uint8Array(sourceBytes.slice(0));

      const isPng =
        doc.mimeType.includes('png') || doc.ext === 'PNG';

      const isJpg =
        doc.mimeType.includes('jpeg') ||
        doc.mimeType.includes('jpg') ||
        doc.ext === 'JPG' ||
        doc.ext === 'JPEG';

      let img;

      if (isPng) {
        img = await pdfDoc.embedPng(u8);
      } else if (isJpg) {
        img = await pdfDoc.embedJpg(u8);
      } else {
        const blob = new Blob([u8], {
          type: doc.mimeType || 'image/png',
        });

        const pngBytes = await convertImageBlobToPng(blob);
        img = await pdfDoc.embedPng(pngBytes);
      }

      const page = pdfDoc.addPage([
        Math.min(img.width, 842),
        Math.min(img.height, 1190),
      ]);

      const scale = Math.min(
        page.getWidth() / img.width,
        page.getHeight() / img.height
      );

      const dw = img.width * scale;
      const dh = img.height * scale;

      page.drawImage(img, {
        x: (page.getWidth() - dw) / 2,
        y: (page.getHeight() - dh) / 2,
        width: dw,
        height: dh,
      });

      return pdfDoc;
    } catch {
      // Fall through to text layout
    }
  }

  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const pageW = 595.28;
  const pageH = 841.89;
  const margin = 48;

  const text = getDocPlainText(doc);

  const sections =
    doc.pages && doc.pages.length > 0 && doc.editedText === undefined
      ? doc.pages.map((p) => ({
          title: winAnsiSafe(p.heading),
          kicker: winAnsiSafe(p.sectionLabel),
          lines: [
            ...p.body.flatMap((b) => [...wrapLines(b, 78), '']),
            ...(p.bullets
              ? p.bullets.flatMap((b) => wrapLines(`* ${b}`, 76))
              : []),
          ],
        }))
      : [
          {
            title: winAnsiSafe(doc.displayTitle),
            kicker: winAnsiSafe(doc.ext),
            lines: wrapLines(text, 78),
          },
        ];

  for (const sec of sections) {
    let page = pdfDoc.addPage([pageW, pageH]);
    let y = pageH - margin;

    page.drawText(sec.kicker, {
      x: margin,
      y,
      size: 9,
      font: bold,
      color: rgb(0.24, 0.28, 0.52),
    });

    y -= 24;

    for (const hLine of wrapLines(sec.title, 44)) {
      page.drawText(hLine, {
        x: margin,
        y,
        size: 17,
        font: bold,
        color: rgb(0.09, 0.1, 0.12),
      });

      y -= 22;
    }

    y -= 8;

    page.drawLine({
      start: { x: margin, y },
      end: { x: pageW - margin, y },
      thickness: 0.75,
      color: rgb(0.88, 0.89, 0.92),
    });

    y -= 22;

    for (const line of sec.lines) {
      if (y < margin + 20) {
        page = pdfDoc.addPage([pageW, pageH]);
        y = pageH - margin;
      }

      if (line === '') {
        y -= 8;
        continue;
      }

      page.drawText(line, {
        x: margin,
        y,
        size: 11,
        font,
        color: rgb(0.16, 0.18, 0.22),
      });

      y -= 16;
    }
  }

  return pdfDoc;
}

/** Parse SVG path commands into polyline segments */
function parsePathPoints(d: string): [number, number][] {
  const pts: [number, number][] = [];

  const regex =
    /([MLCQ])\s*(-?\d+(?:\.\d+)?)[,\s]+(-?\d+(?:\.\d+)?)(?:[,\s]+(-?\d+(?:\.\d+)?)[,\s]+(-?\d+(?:\.\d+)?)(?:[,\s]+(-?\d+(?:\.\d+)?)[,\s]+(-?\d+(?:\.\d+)?))?)?/gi;

  let m: RegExpExecArray | null;

  while ((m = regex.exec(d)) !== null) {
    const cmd = m[1].toUpperCase();

    if (cmd === 'C' && m[6] && m[7]) {
      pts.push([parseFloat(m[2]), parseFloat(m[3])]);
      pts.push([parseFloat(m[4]), parseFloat(m[5])]);
      pts.push([parseFloat(m[6]), parseFloat(m[7])]);
    } else if (cmd === 'Q' && m[4] && m[5]) {
      pts.push([parseFloat(m[2]), parseFloat(m[3])]);
      pts.push([parseFloat(m[4]), parseFloat(m[5])]);
    } else {
      pts.push([parseFloat(m[2]), parseFloat(m[3])]);
    }
  }

  return pts;
}

/** Burn ALL vector annotations, rotation, and watermark into a real PDF byte array */
export async function buildExportedAnnotatedPdf(
  doc: DocItem,
  annotationsByPage: Record<string, VectorAnnotation[]>,
  sourceBytes?: ArrayBuffer | null,
  coordSpace: { w: number; h: number } = { w: 358, h: 520 }
): Promise<Uint8Array> {
  const pdfDoc = await buildPdfDocumentForItem(doc, sourceBytes);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const pages = pdfDoc.getPages();

  for (let i = 0; i < pages.length; i++) {
    const pageNum = i + 1;
    const page = pages[i];
    const { width: pw, height: ph } = page.getSize();

    if (doc.rotationDeg) {
      page.setRotation(
        degrees((page.getRotation().angle + doc.rotationDeg) % 360)
      );
    }

    if (doc.watermarkText) {
      const wm = winAnsiSafe(doc.watermarkText);

      page.drawText(wm, {
        x: pw * 0.16,
        y: ph * 0.45,
        size: Math.min(48, Math.max(24, pw / 11)),
        font: fontBold,
        color: rgb(0.24, 0.28, 0.52),
        opacity: 0.14,
        rotate: degrees(32),
      });
    }

    const pageAnns =
      annotationsByPage[`${doc.id}:${pageNum}`] || [];

    if (pageAnns.length === 0) continue;

    const sx = pw / coordSpace.w;
    const sy = ph / coordSpace.h;

    const toPdfX = (x: number) => x * sx;
    const toPdfY = (y: number) => ph - y * sy;

    for (const ann of pageAnns) {
      const [r, g, b] = INK_RGB[ann.color] || INK_RGB.indigo;
      const color = rgb(r, g, b);

      const opacity = ann.opacity ?? 1;
      const thickness = Math.max(
        1,
        ann.strokeWidth * ((sx + sy) / 2)
      );

      if (ann.kind === 'line') {
        page.drawLine({
          start: {
            x: toPdfX(ann.x1 ?? 0),
            y: toPdfY(ann.y1 ?? 0),
          },
          end: {
            x: toPdfX(ann.x2 ?? 0),
            y: toPdfY(ann.y2 ?? 0),
          },
          thickness,
          color,
          opacity,
        });
      } else if (ann.kind === 'rect') {
        const w = (ann.width ?? 0) * sx;
        const h = (ann.height ?? 0) * sy;

        page.drawRectangle({
          x: toPdfX(ann.x ?? 0),
          y: toPdfY((ann.y ?? 0) + (ann.height ?? 0)),
          width: w,
          height: h,
          borderColor: color,
          borderWidth: thickness,
          opacity,
        });
      } else if (ann.kind === 'ellipse') {
        page.drawEllipse({
          x: toPdfX(ann.cx ?? 0),
          y: toPdfY(ann.cy ?? 0),
          xScale: (ann.rx ?? 1) * sx,
          yScale: (ann.ry ?? 1) * sy,
          borderColor: color,
          borderWidth: thickness,
          opacity,
        });
      } else if (ann.kind === 'text' && ann.text) {
        page.drawText(winAnsiSafe(ann.text), {
          x: toPdfX(ann.x ?? 24),
          y: toPdfY(ann.y ?? 60),
          size: Math.max(11, 13 * sx),
          font: fontBold,
          color,
          opacity,
        });
      } else if (ann.kind === 'path' && ann.d) {
        const pts = parsePathPoints(ann.d);

        for (let k = 1; k < pts.length; k++) {
          page.drawLine({
            start: {
              x: toPdfX(pts[k - 1][0]),
              y: toPdfY(pts[k - 1][1]),
            },
            end: {
              x: toPdfX(pts[k][0]),
              y: toPdfY(pts[k][1]),
            },
            thickness,
            color,
            opacity,
          });
        }
      }
    }
  }

  return pdfDoc.save();
}

/** Bake annotations onto an actual image file and return PNG bytes */
export async function exportAnnotatedImagePng(
  sourceBytes: ArrayBuffer,
  mimeType: string,
  annotations: VectorAnnotation[],
  coordSpace: { w: number; h: number } = { w: 358, h: 520 }
): Promise<Blob> {
  const blob = new Blob([sourceBytes.slice(0)], {
    type: mimeType || 'image/png',
  });

  const url = URL.createObjectURL(blob);

  let img: HTMLImageElement;

  try {
    img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();

      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }

  const canvas = document.createElement('canvas');

  canvas.width = img.naturalWidth || 1000;
  canvas.height = img.naturalHeight || 1000;

  const ctx = canvas.getContext('2d')!;

  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  const sx = canvas.width / coordSpace.w;
  const sy = canvas.height / coordSpace.h;

  for (const ann of annotations) {
    ctx.save();

    ctx.strokeStyle = INK_HEX_EXPORT[ann.color] || '#3D4785';
    ctx.fillStyle = INK_HEX_EXPORT[ann.color] || '#3D4785';

    ctx.lineWidth = Math.max(
      2,
      ann.strokeWidth * ((sx + sy) / 2)
    );

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalAlpha = ann.opacity ?? 1;

    if (ann.kind === 'line') {
      ctx.beginPath();
      ctx.moveTo(
        (ann.x1 ?? 0) * sx,
        (ann.y1 ?? 0) * sy
      );
      ctx.lineTo(
        (ann.x2 ?? 0) * sx,
        (ann.y2 ?? 0) * sy
      );
      ctx.stroke();
    } else if (ann.kind === 'rect') {
      ctx.strokeRect(
        (ann.x ?? 0) * sx,
        (ann.y ?? 0) * sy,
        (ann.width ?? 0) * sx,
        (ann.height ?? 0) * sy
      );
    } else if (ann.kind === 'ellipse') {
      ctx.beginPath();

      ctx.ellipse(
        (ann.cx ?? 0) * sx,
        (ann.cy ?? 0) * sy,
        Math.abs((ann.rx ?? 1) * sx),
        Math.abs((ann.ry ?? 1) * sy),
        0,
        0,
        Math.PI * 2
      );

      ctx.stroke();
    } else if (ann.kind === 'text' && ann.text) {
      ctx.font = `600 ${Math.max(16, 15 * sx)}px sans-serif`;

      ctx.fillText(
        ann.text,
        (ann.x ?? 24) * sx,
        (ann.y ?? 60) * sy
      );
    } else if (ann.kind === 'path' && ann.d) {
      const pts = parsePathPoints(ann.d);

      if (pts.length > 1) {
        ctx.beginPath();
        ctx.moveTo(pts[0][0] * sx, pts[0][1] * sy);

        for (let k = 1; k < pts.length; k++) {
          ctx.lineTo(pts[k][0] * sx, pts[k][1] * sy);
        }

        ctx.stroke();
      }
    }

    ctx.restore();
  }

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) =>
        b
          ? resolve(b)
          : reject(new Error('PNG export failed')),
      'image/png'
    );
  });
}

/** Merge multiple real PDFs into a single valid PDF binary */
export async function mergePdfDocuments(
  items: { doc: DocItem; bytes?: ArrayBuffer | null }[]
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  const merged = await PDFDocument.create();

  for (const item of items) {
    const src = await buildPdfDocumentForItem(
      item.doc,
      item.bytes
    );

    const copied = await merged.copyPages(
      src,
      src.getPageIndices()
    );

    copied.forEach((p) => merged.addPage(p));
  }

  const bytes = await merged.save();

  return {
    bytes,
    pageCount: merged.getPageCount(),
  };
}

/** Split or extract specific pages from a real PDF */
export async function extractPdfPages(
  doc: DocItem,
  sourceBytes: ArrayBuffer | null | undefined,
  rangeStr: string
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  const src = await buildPdfDocumentForItem(doc, sourceBytes);
  const total = src.getPageCount();

  const indices = parsePageRange(rangeStr, total);

  if (indices.length === 0) {
    throw new Error(
      `No valid pages found in "${rangeStr}" (1-${total}).`
    );
  }

  const out = await PDFDocument.create();

  const copied = await out.copyPages(src, indices);

  copied.forEach((p) => out.addPage(p));

  return {
    bytes: await out.save(),
    pageCount: out.getPageCount(),
  };
}

/** Reorder pages in a real PDF */
export async function reorderPdfBytes(
  doc: DocItem,
  sourceBytes: ArrayBuffer | null | undefined,
  oneBasedOrder: number[]
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  const src = await buildPdfDocumentForItem(doc, sourceBytes);
  const total = src.getPageCount();

  const valid = oneBasedOrder
    .filter((p) => p >= 1 && p <= total)
    .map((p) => p - 1);

  const remaining = src
    .getPageIndices()
    .filter((idx) => !valid.includes(idx));

  const out = await PDFDocument.create();

  const copied = await out.copyPages(
    src,
    [...valid, ...remaining]
  );

  copied.forEach((p) => out.addPage(p));

  return {
    bytes: await out.save(),
    pageCount: out.getPageCount(),
  };
}

/** Convert any browser-supported image Blob/File to PNG bytes via canvas */
async function convertImageBlobToPng(
  blob: Blob
): Promise<Uint8Array> {
  const url = URL.createObjectURL(blob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();

      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = url;
    });

    const canvas = document.createElement('canvas');

    canvas.width = img.naturalWidth || 1200;
    canvas.height = img.naturalHeight || 900;

    const ctx = canvas.getContext('2d');

    if (!ctx) {
      throw new Error('Canvas unavailable');
    }

    ctx.drawImage(img, 0, 0);

    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) =>
          b
            ? resolve(b)
            : reject(new Error('PNG conversion failed')),
        'image/png'
      );
    });

    return new Uint8Array(await pngBlob.arrayBuffer());
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function convertImageFileToPng(
  file: File
): Promise<Uint8Array> {
  return convertImageBlobToPng(file);
}

/** Re-save a PDF with object stream compression */
export async function compressPdfDocument(
  doc: DocItem,
  sourceBytes: ArrayBuffer | null | undefined,
  preset: 'compact' | 'balanced' | 'print'
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  const pdfDoc = await buildPdfDocumentForItem(doc, sourceBytes);

  if (preset === 'compact' || preset === 'balanced') {
    pdfDoc.setCreator('DOCURA');
    pdfDoc.setProducer('DOCURA Local Engine');
    pdfDoc.setKeywords([]);
    pdfDoc.setSubject('');
  }

  const bytes = await pdfDoc.save({
    useObjectStreams: true,
    addDefaultPage: false,
  });

  return {
    bytes,
    pageCount: pdfDoc.getPageCount(),
  };
}

/** Build a real multi-page PDF from actual uploaded Image Files */
export async function buildPdfFromImageFiles(
  files: File[]
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  const pdfDoc = await PDFDocument.create();

  for (const file of files) {
    try {
      const isPng =
        file.type.includes('png') ||
        /\.png$/i.test(file.name);

      const isJpg =
        file.type.includes('jpeg') ||
        file.type.includes('jpg') ||
        /\.(jpe?g)$/i.test(file.name);

      let img;

      if (isPng) {
        img = await pdfDoc.embedPng(
          new Uint8Array(await file.arrayBuffer())
        );
      } else if (isJpg) {
        img = await pdfDoc.embedJpg(
          new Uint8Array(await file.arrayBuffer())
        );
      } else {
        const pngBytes = await convertImageFileToPng(file);
        img = await pdfDoc.embedPng(pngBytes);
      }

      const pageW = 595.28;
      const pageH = 841.89;

      const page = pdfDoc.addPage([pageW, pageH]);

      const scale = Math.min(
        (pageW - 48) / img.width,
        (pageH - 48) / img.height
      );

      const dw = img.width * scale;
      const dh = img.height * scale;

      page.drawImage(img, {
        x: (pageW - dw) / 2,
        y: (pageH - dh) / 2,
        width: dw,
        height: dh,
      });
    } catch {
      const page = pdfDoc.addPage([595.28, 841.89]);
      const font = await pdfDoc.embedFont(StandardFonts.Helvetica);

      page.drawText(
        winAnsiSafe(
          `Embedded image: ${file.name} (${file.type || 'image'})`
        ),
        {
          x: 48,
          y: 780,
          size: 12,
          font,
        }
      );
    }
  }

  const bytes = await pdfDoc.save();

  return {
    bytes,
    pageCount: pdfDoc.getPageCount(),
  };
}