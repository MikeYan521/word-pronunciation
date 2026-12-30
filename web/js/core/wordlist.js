// Custom word-list recognition and document text extraction.
// Pure parsing helpers are exported separately so they can be tested in Node.

const MAX_WORDS = 5000;
const WORD_RE = /[A-Za-z]+(?:[’'][A-Za-z]+)*(?:-[A-Za-z]+)*/g;
const WORD_ONLY_RE = /^[A-Za-z]+(?:[’'][A-Za-z]+)*(?:-[A-Za-z]+)*$/;

export function normalizeWordKey(value) {
  return String(value || "")
    .normalize("NFKC")
    .replace(/[‘’]/g, "'")
    .trim()
    .toLowerCase();
}

export function isValidWordToken(value) {
  const token = String(value || "").trim();
  if (!WORD_ONLY_RE.test(token) || token.length > 48) return false;
  return token.length > 1 || /^[ai]$/i.test(token);
}

/**
 * Extract Latin-script words while preserving the spelling of first occurrence.
 * Noise such as URLs/e-mails is removed first; uncommon fragments are reported
 * instead of discarding the whole batch.
 */
export function analyzeWordlistText(text, { source = "paste" } = {}) {
  const cleaned = String(text || "")
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/\b[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}\b/g, " ");
  const matches = cleaned.match(WORD_RE) || [];
  const seen = new Set();
  const words = [];
  const ignored = [];
  let duplicateCount = 0;
  let overflowCount = 0;

  for (const raw of matches) {
    const display = raw.trim();
    if (!isValidWordToken(display)) {
      ignored.push(display);
      continue;
    }
    const lemma = normalizeWordKey(display);
    if (seen.has(lemma)) {
      duplicateCount += 1;
      continue;
    }
    if (words.length >= MAX_WORDS) {
      overflowCount += 1;
      continue;
    }
    seen.add(lemma);
    words.push({ display, lemma });
  }

  const warnings = [];
  if (!words.length) warnings.push("没有识别到可用的英文单词，请检查输入内容。");
  if (ignored.length) {
    warnings.push(`已忽略 ${ignored.length} 个过短、过长或格式异常的片段。`);
  }
  if (overflowCount) warnings.push(`单词超过 ${MAX_WORDS} 个，仅保留前 ${MAX_WORDS} 个，请拆分导入。`);
  const numericGarbage = (cleaned.match(/[A-Za-z]*\d[A-Za-z\d]*/g) || []).length;
  if (numericGarbage) warnings.push("检测到含数字的内容，已自动忽略数字和非英文部分。");
  if (source !== "paste" && /[.!?。！？]/.test(cleaned) && words.length > 20) {
    warnings.push("文件中可能包含句子或解释性文字；已提取其中英文词，请在预览中删除不需要的词。");
  }

  return {
    words,
    duplicateCount,
    ignoredCount: ignored.length,
    overflowCount,
    warnings,
  };
}

export function mergeUniqueWords(existing, additions) {
  const seen = new Set(existing.map((word) => normalizeWordKey(word.lemma || word.display)));
  const merged = existing.slice();
  let added = 0;
  let duplicates = 0;
  for (const word of additions) {
    const lemma = normalizeWordKey(word.lemma || word.display);
    if (!lemma || seen.has(lemma)) {
      duplicates += 1;
      continue;
    }
    seen.add(lemma);
    merged.push({ display: String(word.display || word.lemma).trim(), lemma });
    added += 1;
  }
  return { words: merged, added, duplicates };
}

function xmlDecode(value) {
  return String(value || "")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, number) => String.fromCodePoint(Number(number)))
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function docxXmlToText(xml) {
  const paragraphs = [];
  for (const match of xml.matchAll(/<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g)) {
    const parts = [];
    for (const textNode of match[1].matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)) {
      parts.push(xmlDecode(textNode[1]));
    }
    paragraphs.push(parts.join(""));
  }
  return paragraphs.join("\n");
}

function xlsxSharedStrings(xml) {
  if (!xml) return [];
  const strings = [];
  for (const item of xml.matchAll(/<si(?:\s[^>]*)?>([\s\S]*?)<\/si>/g)) {
    const parts = [];
    for (const textNode of item[1].matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)) {
      parts.push(xmlDecode(textNode[1]));
    }
    strings.push(parts.join(""));
  }
  return strings;
}

function xlsxSheetToText(xml, sharedStrings) {
  const lines = [];
  for (const cell of xml.matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g)) {
    const attrs = cell[1];
    const body = cell[2];
    const type = (/\bt=["']([^"']+)["']/.exec(attrs) || [])[1] || "";
    let value = "";
    if (type === "inlineStr") {
      value = [...body.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)]
        .map((match) => xmlDecode(match[1])).join("");
    } else {
      const raw = (/<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/.exec(body) || [])[1];
      if (raw !== undefined) {
        value = type === "s"
          ? (sharedStrings[Number(raw)] ?? "")
          : xmlDecode(raw);
      }
    }
    if (value.trim()) lines.push(value.trim());
  }
  return lines.join("\n");
}

async function inflateRaw(bytes) {
  if (typeof DecompressionStream === "undefined") {
    throw new Error("当前浏览器不支持解压 DOCX/XLSX，请升级浏览器后重试");
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Minimal ZIP reader for standard DOCX/XLSX packages. */
export async function readZipEntries(arrayBuffer, wanted = null) {
  const bytes = new Uint8Array(arrayBuffer);
  const view = new DataView(arrayBuffer);
  let eocd = -1;
  for (let offset = bytes.length - 22; offset >= Math.max(0, bytes.length - 65557); offset -= 1) {
    if (view.getUint32(offset, true) === 0x06054b50) { eocd = offset; break; }
  }
  if (eocd < 0) throw new Error("文件不是有效的 DOCX/XLSX 压缩包");
  const count = view.getUint16(eocd + 10, true);
  let offset = view.getUint32(eocd + 16, true);
  const decoder = new TextDecoder("utf-8");
  const entries = new Map();
  for (let index = 0; index < count; index += 1) {
    if (view.getUint32(offset, true) !== 0x02014b50) throw new Error("文件压缩目录损坏");
    const method = view.getUint16(offset + 10, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const localOffset = view.getUint32(offset + 42, true);
    const name = decoder.decode(bytes.slice(offset + 46, offset + 46 + nameLength));
    offset += 46 + nameLength + extraLength + commentLength;
    if (wanted && !wanted(name)) continue;
    if (view.getUint32(localOffset, true) !== 0x04034b50) throw new Error("文件压缩条目损坏");
    const localNameLength = view.getUint16(localOffset + 26, true);
    const localExtraLength = view.getUint16(localOffset + 28, true);
    const start = localOffset + 30 + localNameLength + localExtraLength;
    const compressed = bytes.slice(start, start + compressedSize);
    let data;
    if (method === 0) data = compressed;
    else if (method === 8) data = await inflateRaw(compressed);
    else throw new Error(`不支持的文件压缩方式：${method}`);
    entries.set(name, data);
  }
  return entries;
}

export function extractDocxTextFromEntries(entries) {
  const xmlBytes = entries.get("word/document.xml");
  if (!xmlBytes) throw new Error("DOCX 中缺少正文文档，文件可能已损坏");
  const xml = new TextDecoder("utf-8").decode(xmlBytes);
  const text = docxXmlToText(xml);
  if (!text.trim()) throw new Error("DOCX 中没有可读取的文字");
  return text;
}

export function extractXlsxTextFromEntries(entries) {
  const decoder = new TextDecoder("utf-8");
  const shared = entries.has("xl/sharedStrings.xml")
    ? xlsxSharedStrings(decoder.decode(entries.get("xl/sharedStrings.xml")))
    : [];
  const sheetNames = [...entries.keys()]
    .filter((name) => /^xl\/worksheets\/sheet\d+\.xml$/.test(name))
    .sort((a, b) => Number(a.match(/(\d+)\.xml$/)[1]) - Number(b.match(/(\d+)\.xml$/)[1]));
  if (!sheetNames.length) throw new Error("XLSX 中没有可读取的工作表");
  const text = sheetNames
    .map((name) => xlsxSheetToText(decoder.decode(entries.get(name)), shared))
    .filter(Boolean)
    .join("\n");
  if (!text.trim()) throw new Error("XLSX 中没有可读取的文字");
  return text;
}

export function fileExtension(name) {
  const match = /\.([^.]+)$/.exec(String(name || ""));
  return match ? match[1].toLowerCase() : "";
}

export async function extractTextFromFile(file, { onProgress = null, maxBytes = 20 * 1024 * 1024 } = {}) {
  if (!file) throw new Error("没有选择文件");
  if (file.size > maxBytes) {
    throw new Error(`文件过大（${(file.size / 1024 / 1024).toFixed(1)} MB），最大支持 ${maxBytes / 1024 / 1024} MB`);
  }
  const ext = fileExtension(file.name);
  onProgress?.({ percent: 8, message: `正在读取 ${file.name}…` });
  if (ext === "txt" || ext === "csv") {
    const text = await file.text();
    onProgress?.({ percent: 100, message: "文本读取完成" });
    return { text, warnings: [], kind: ext };
  }
  if (ext === "docx") {
    onProgress?.({ percent: 25, message: "正在解压 DOCX…" });
    const entries = await readZipEntries(await file.arrayBuffer(), (name) => name === "word/document.xml");
    const text = extractDocxTextFromEntries(entries);
    onProgress?.({ percent: 100, message: "DOCX 文字提取完成" });
    return { text, warnings: [], kind: ext };
  }
  if (ext === "xlsx") {
    onProgress?.({ percent: 25, message: "正在读取 XLSX 工作簿…" });
    const entries = await readZipEntries(
      await file.arrayBuffer(),
      (name) => name === "xl/sharedStrings.xml" || /^xl\/worksheets\/sheet\d+\.xml$/.test(name),
    );
    const text = extractXlsxTextFromEntries(entries);
    onProgress?.({ percent: 100, message: "XLSX 单元格提取完成" });
    return { text, warnings: [], kind: ext };
  }
  if (ext === "pdf") {
    onProgress?.({ percent: 12, message: "正在加载 PDF 解析器…" });
    const { extractPdf } = await import("./pdftext.js?v=20261230-1");
    const parsed = await extractPdf(file, {
      useOcr: false,
      onProgress(page, total, stage) {
        onProgress?.({
          percent: Math.min(95, Math.round((page / Math.max(1, total)) * 85) + 10),
          message: `正在${stage || "提取 PDF 文本"}（${page}/${total} 页）…`,
        });
      },
    });
    const text = parsed.pages.map((page) => page.text || "").join("\n").trim();
    if (!text || parsed.pages.every((page) => !page.has_text)) {
      throw new Error("这个 PDF 没有可读取的文本层，可能是扫描版或纯图片 PDF；请改用带文字的 PDF。");
    }
    const warnings = [...(parsed.warnings || [])];
    if (parsed.scanned) warnings.push("PDF 包含扫描页，这些页面未自动识别文字。");
    onProgress?.({ percent: 100, message: "PDF 文本提取完成" });
    return { text, warnings, kind: ext };
  }
  throw new Error("仅支持 TXT、DOCX、XLSX、CSV 和 PDF 文件");
}
