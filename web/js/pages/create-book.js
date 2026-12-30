// Create a user-curated wordbook from pasted text or TXT/DOCX/XLSX/CSV/PDF.

import { api } from '../api.js?v=20261228-2';
import { el, mount, toast } from '../ui.js?v=20261228-2';
import {
  analyzeWordlistText, extractTextFromFile, fileExtension,
  isValidWordToken, mergeUniqueWords, normalizeWordKey,
} from '../core/wordlist.js?v=20261230-1';

const ACCEPTED = ".txt,.docx,.xlsx,.csv,.pdf";

export async function render(root) {
  const state = {
    words: [],
    warnings: [],
    duplicateCount: 0,
    ignoredCount: 0,
    sourceName: "",
    creating: false,
    processingFile: false,
  };

  const nameInput = el("input", {
    id: "wb-name", type: "text", maxlength: "120",
    placeholder: "例如：我的雅思高频词", autocomplete: "off",
  });
  const descInput = el("textarea", {
    id: "wb-desc", rows: "3", maxlength: "2000",
    placeholder: "选填：记录这本单词本的用途、课程或复习目标",
  });
  const pasteInput = el("textarea", {
    class: "wordlist-paste", rows: "9",
    placeholder: "直接粘贴单词，例如：\napple\nbanana, orange; beautiful\nenvironment",
    spellcheck: "false", autocapitalize: "off", autocomplete: "off",
  });
  const fileInput = el("input", { type: "file", accept: ACCEPTED, hidden: true });
  const dropzone = el("div", {
    class: "wordbook-dropzone", tabindex: "0", role: "button",
    "aria-label": "选择或拖入单词文件",
  }, [
    el("div", { class: "wordbook-dropzone-icon", text: "⇧" }),
    el("div", { class: "wordbook-dropzone-title", text: "点击选择文件，或把文件拖到这里" }),
    el("div", { class: "tiny muted", text: "支持 TXT、DOCX、XLSX、CSV、PDF · 单个文件最大 20 MB" }),
    el("div", { class: "tiny muted", text: "扫描版 PDF 没有文本层时会明确提示，不会生成错误词表。" }),
    fileInput,
  ]);
  const importStatus = el("div", { class: "small muted wordbook-import-status", text: "等待粘贴文字或选择文件…" });
  const progressFill = el("span", { style: "width:0%" });
  const progressBar = el("div", { class: "progress wordbook-import-progress", hidden: true }, [progressFill]);
  const warningHost = el("div", { class: "wordlist-warnings" });
  const previewHost = el("div", { class: "wordlist-preview" });
  const countTag = el("span", { class: "tag ok", text: "0 WORDS" });
  const manualInput = el("input", {
    type: "text", placeholder: "手动添加或修改单词", autocomplete: "off",
    spellcheck: "false", "aria-label": "手动添加单词",
  });
  const addButton = el("button", { class: "btn small", type: "button", text: "+ 添加" });
  const createButton = el("button", { class: "btn primary wordbook-create-btn", type: "button", text: "创建单词本" });
  const clearButton = el("button", { class: "btn ghost small", type: "button", text: "清空导入内容" });

  let pasteTimer = null;

  function updateCreateButton() {
    const hasTitle = Boolean(nameInput.value.trim());
    createButton.disabled = state.creating || state.processingFile || !hasTitle || !state.words.length;
    createButton.textContent = state.creating
      ? "正在创建…"
      : `创建单词本${state.words.length ? `（${state.words.length} 词）` : ""}`;
  }

  function renderWarnings() {
    const warnings = state.warnings.filter(Boolean);
    mount(warningHost, ...warnings.map((message) =>
      el("div", { class: "notice warn compact", text: message })));
  }

  function renderPreview() {
    countTag.textContent = `${state.words.length} WORDS`;
    renderWarnings();
    if (!state.words.length) {
      mount(previewHost, el("div", { class: "wordlist-empty muted" }, [
        el("div", { class: "empty-mark", text: "Aa" }),
        el("div", { text: "识别后的单词会显示在这里，可删除、添加或修改拼写。" }),
      ]));
      updateCreateButton();
      return;
    }
    const rows = state.words.map((word, index) => {
      const input = el("input", {
        type: "text", value: word.display, "aria-label": `第 ${index + 1} 个单词`,
        autocomplete: "off", spellcheck: "false",
      });
      input.addEventListener("change", () => {
        const value = input.value.trim();
        if (!isValidWordToken(value)) {
          input.value = word.display;
          toast("请输入有效的英文单词（可包含撇号或连字符）", "err");
          return;
        }
        const key = normalizeWordKey(value);
        const duplicateIndex = state.words.findIndex((item, itemIndex) =>
          itemIndex !== index && normalizeWordKey(item.lemma || item.display) === key);
        if (duplicateIndex >= 0) {
          input.value = word.display;
          toast("预览中已经有这个单词", "err");
          return;
        }
        state.words[index] = { display: value, lemma: key };
      });
      return el("div", { class: "wordlist-preview-row" }, [
        el("span", { class: "wordlist-order", text: String(index + 1).padStart(2, "0") }),
        input,
        el("button", {
          class: "btn ghost small wordlist-remove", type: "button", text: "删除",
          title: `删除 ${word.display}`,
          onclick: () => {
            state.words.splice(index, 1);
            renderPreview();
          },
        }),
      ]);
    });
    mount(previewHost, ...rows);
    updateCreateButton();
  }

  function applyText(text, source = "paste", fileWarnings = []) {
    const analysis = analyzeWordlistText(text, { source });
    state.words = analysis.words;
    state.duplicateCount = analysis.duplicateCount;
    state.ignoredCount = analysis.ignoredCount;
    state.warnings = [...fileWarnings, ...analysis.warnings];
    if (analysis.words.length) {
      importStatus.textContent = `已识别 ${analysis.words.length} 个单词`
        + (analysis.duplicateCount ? `，自动去重 ${analysis.duplicateCount} 个` : "")
        + (analysis.ignoredCount ? `，忽略异常片段 ${analysis.ignoredCount} 个` : "");
    } else if (text.trim()) {
      importStatus.textContent = "没有从当前内容中识别到英文单词。";
    } else {
      importStatus.textContent = "等待粘贴文字或选择文件…";
    }
    renderPreview();
  }

  pasteInput.addEventListener("input", () => {
    clearTimeout(pasteTimer);
    pasteTimer = setTimeout(() => applyText(pasteInput.value, "paste"), 220);
  });

  function resetImport() {
    clearTimeout(pasteTimer);
    pasteInput.value = "";
    fileInput.value = "";
    state.words = [];
    state.warnings = [];
    state.sourceName = "";
    progressBar.hidden = true;
    progressFill.style.width = "0%";
    importStatus.textContent = "已清空，等待粘贴文字或选择文件…";
    renderPreview();
  }
  clearButton.addEventListener("click", resetImport);

  async function handleFile(file) {
    if (!file || state.processingFile) return;
    clearTimeout(pasteTimer);
    state.processingFile = true;
    state.warnings = [];
    updateCreateButton();
    progressBar.hidden = false;
    progressFill.style.width = "4%";
    importStatus.textContent = `正在处理 ${file.name}…`;
    try {
      const result = await extractTextFromFile(file, {
        onProgress({ percent, message }) {
          progressFill.style.width = `${Math.max(4, Math.min(100, percent))}%`;
          importStatus.textContent = message;
        },
      });
      pasteInput.value = result.text;
      state.sourceName = file.name;
      applyText(result.text, fileExtension(file.name), result.warnings || []);
      toast(`${file.name} 处理完成，请检查预览`, "ok");
    } catch (err) {
      state.words = [];
      state.warnings = [err.message || "文件处理失败"];
      importStatus.textContent = `处理失败：${err.message || "无法读取文件"}`;
      renderPreview();
      toast(importStatus.textContent, "err");
    } finally {
      state.processingFile = false;
      fileInput.value = "";
      updateCreateButton();
    }
  }

  fileInput.addEventListener("change", () => handleFile(fileInput.files?.[0]));
  dropzone.addEventListener("click", (event) => {
    if (event.target !== fileInput && !state.processingFile) fileInput.click();
  });
  dropzone.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (!state.processingFile) fileInput.click();
    }
  });
  for (const type of ["dragenter", "dragover"]) {
    dropzone.addEventListener(type, (event) => {
      event.preventDefault();
      dropzone.classList.add("over");
    });
  }
  dropzone.addEventListener("dragleave", () => dropzone.classList.remove("over"));
  dropzone.addEventListener("drop", (event) => {
    event.preventDefault();
    dropzone.classList.remove("over");
    handleFile(event.dataTransfer?.files?.[0]);
  });

  function addManualWords() {
    const analysis = analyzeWordlistText(manualInput.value, { source: "paste" });
    if (!analysis.words.length) {
      toast("请输入有效的英文单词", "err");
      return;
    }
    const merged = mergeUniqueWords(state.words, analysis.words);
    state.words = merged.words;
    manualInput.value = "";
    if (!merged.added) toast("这些单词已经在预览中", "err");
    renderPreview();
  }
  addButton.addEventListener("click", addManualWords);
  manualInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      addManualWords();
    }
  });

  nameInput.addEventListener("input", updateCreateButton);
  createButton.addEventListener("click", async () => {
    if (state.creating) return;
    const title = nameInput.value.trim();
    if (!title) {
      toast("请输入单词本名称", "err");
      nameInput.focus();
      return;
    }
    if (!state.words.length) {
      toast("至少需要一个英文单词", "err");
      return;
    }
    state.creating = true;
    updateCreateButton();
    try {
      const result = await api.createCustomWordbook({
        title,
        description: descInput.value.trim(),
        words: state.words,
      });
      const bookId = result?.textbook?.id ?? result?.textbook_id;
      if (!bookId) throw new Error("服务器没有返回新单词本编号");
      toast(`《${title}》已创建`, "ok");
      location.hash = `/book/${bookId}`;
    } catch (err) {
      toast(`创建失败：${err.message || err}`, "err");
      state.creating = false;
      updateCreateButton();
    }
  });

  mount(root,
    el("div", { class: "crumbs" }, [
      el("a", { href: "#/", text: "首页" }), " / ",
      el("a", { href: "#/books", text: "单词书" }), " / 创建单词本",
    ]),
    el("div", { class: "page-head wordbook-create-head" }, [
      el("div", {}, [
        el("div", { class: "eyebrow", text: "CUSTOM WORDBOOK" }),
        el("h1", { text: "创建单词本" }),
        el("div", { class: "sub", text: "粘贴单词或上传文件，识别后可以逐词检查和修改。" }),
      ]),
    ]),
    el("section", { class: "pixel-panel wordbook-basic-card" }, [
      el("label", { class: "field" }, [
        el("span", { text: "单词本名称 *" }),
        nameInput,
      ]),
      el("label", { class: "field" }, [
        el("span", { text: "单词本描述" }),
        descInput,
      ]),
    ]),
    el("div", { class: "wordbook-create-grid" }, [
      el("section", { class: "pixel-panel wordbook-import-card" }, [
        el("div", { class: "panel-title" }, [
          el("span", { class: "pixel-cube blue", "aria-hidden": "true" }),
          el("div", {}, [
            el("h2", { text: "导入单词" }),
            el("div", { class: "tiny muted", text: "PASTE OR UPLOAD" }),
          ]),
          el("span", { class: "spacer" }),
          clearButton,
        ]),
        el("div", { class: "wordbook-import-block" }, [
          el("label", { class: "field" }, [
            el("span", { text: "粘贴单词" }),
            pasteInput,
          ]),
          el("div", { class: "tiny muted", text: "支持每行一个、空格分隔、逗号或分号分隔；保留首次出现的拼写并自动去重。" }),
        ]),
        dropzone,
        progressBar,
        importStatus,
      ]),
      el("section", { class: "pixel-panel wordbook-preview-card" }, [
        el("div", { class: "panel-title wordbook-preview-title" }, [
          el("span", { class: "pixel-cube gold", "aria-hidden": "true" }),
          el("div", {}, [
            el("h2", { text: "单词预览" }),
            el("div", { class: "tiny muted", text: "REVIEW & EDIT" }),
          ]),
          el("span", { class: "spacer" }),
          countTag,
        ]),
        el("div", { class: "wordlist-manual-add" }, [manualInput, addButton]),
        warningHost,
        previewHost,
      ]),
    ]),
    el("div", { class: "wordbook-create-foot" }, [
      el("span", { class: "small muted", text: "创建后可直接使用现有的英美发音、循环播放、收藏、掌握和学习统计。" }),
      el("span", { class: "spacer" }),
      el("a", { class: "btn", href: "#/", text: "取消" }),
      createButton,
    ]),
  );
  renderPreview();
}
