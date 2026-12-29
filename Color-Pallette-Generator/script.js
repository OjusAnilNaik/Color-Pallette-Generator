const MIN_COLORS = 3;
const MAX_COLORS = 8;
const MAX_HISTORY = 40;
const FAVORITES_KEY = "cpg_favorites_v1";
const THEME_KEY = "cpg_theme_v1";

// DOM references
const generateBtn = document.getElementById("generate-btn");
const undoBtn = document.getElementById("undo-btn");
const redoBtn = document.getElementById("redo-btn");
const harmonySelect = document.getElementById("harmony-select");
const moodSelect = document.getElementById("mood-select");
const addColorBtn = document.getElementById("add-color-btn");
const removeColorBtn = document.getElementById("remove-color-btn");
const paletteCount = document.getElementById("palette-count");
const paletteContainer = document.getElementById("palette-container");
const formatSwitcher = document.getElementById("format-switcher");
const visionSelect = document.getElementById("vision-select");
const extractImgBtn = document.getElementById("extract-img-btn");
const imageUploadInput = document.getElementById("image-upload-input");
const dropZone = document.getElementById("drop-zone");
const previewToggleBtn = document.getElementById("preview-toggle-btn");
const uiPreviewSection = document.getElementById("ui-preview-section");
const previewFrame = document.getElementById("preview-frame");
const pvSwatchCount = document.getElementById("pv-swatch-count");
const pvMiniDots = document.getElementById("pv-mini-dots");
const themeToggleBtn = document.getElementById("theme-toggle-btn");
const shareBtn = document.getElementById("share-btn");
const exportBtn = document.getElementById("export-btn");
const resetBtn = document.getElementById("reset-btn");
const exportModal = document.getElementById("export-modal");
const exportCode = document.getElementById("export-code");
const copyExportBtn = document.getElementById("copy-export-btn");
const downloadPngBtn = document.getElementById("download-png-btn");
const favoritesBtn = document.getElementById("favorites-btn");
const favoritesModal = document.getElementById("favorites-modal");
const favoritesCount = document.getElementById("favorites-count");
const saveFavoriteForm = document.getElementById("save-favorite-form");
const favoriteNameInput = document.getElementById("favorite-name-input");
const favoritesList = document.getElementById("favorites-list");
const toast = document.getElementById("toast");

// App state
let palette = [];
let history = [];
let historyIndex = -1;
let currentFormat = "hex";
let currentExportTab = "css";
let dragSourceIndex = null;
let toastTimer;

// ---------------- Initialization ----------------
function init() {
    loadTheme();
    updateFavoritesBadge();

    const hashPalette = readPaletteFromHash();
    if (hashPalette) {
        palette = hashPalette.map((hex) => ({ hex, locked: false }));
        renderPalette();
        pushHistory();
        showToast("Loaded palette from shared link!");
    } else {
        generatePalette(5);
    }
}

// ---------------- Event Listeners ----------------
generateBtn.addEventListener("click", () => generatePalette());
undoBtn.addEventListener("click", undo);
redoBtn.addEventListener("click", redo);
addColorBtn.addEventListener("click", addColor);
removeColorBtn.addEventListener("click", removeColor);

harmonySelect.addEventListener("change", () => generatePalette());
moodSelect.addEventListener("change", () => generatePalette());

formatSwitcher.addEventListener("click", (e) => {
    const btn = e.target.closest(".seg-btn");
    if (!btn) return;
    currentFormat = btn.dataset.format;
    formatSwitcher.querySelectorAll(".seg-btn").forEach((b) => {
        b.classList.toggle("active", b === btn);
    });
    renderPalette();
});

visionSelect.addEventListener("change", applyVisionFilter);

previewToggleBtn.addEventListener("click", () => {
    const willShow = uiPreviewSection.hidden;
    uiPreviewSection.hidden = !willShow;
    previewToggleBtn.classList.toggle("active", willShow);
    previewToggleBtn.setAttribute("aria-pressed", String(willShow));
    if (willShow) updateLivePreview();
});

themeToggleBtn.addEventListener("click", toggleTheme);
shareBtn.addEventListener("click", copyShareLink);
resetBtn.addEventListener("click", resetToDefaults);

exportBtn.addEventListener("click", () => {
    updateExportCode();
    openModal(exportModal);
});

copyExportBtn.addEventListener("click", () => {
    navigator.clipboard
        .writeText(exportCode.textContent)
        .then(() => showToast(`Copied ${currentExportTab.toUpperCase()} export!`))
        .catch(() => showToast("Failed to copy export code.", true));
});

downloadPngBtn.addEventListener("click", downloadPalettePng);

document.querySelectorAll("[data-export-tab]").forEach((tab) => {
    tab.addEventListener("click", () => {
        currentExportTab = tab.dataset.exportTab;
        document.querySelectorAll("[data-export-tab]").forEach((t) => {
            t.classList.toggle("active", t === tab);
        });
        updateExportCode();
    });
});

favoritesBtn.addEventListener("click", () => {
    renderFavoritesList();
    openModal(favoritesModal);
});

saveFavoriteForm.addEventListener("submit", (e) => {
    e.preventDefault();
    saveCurrentFavorite(favoriteNameInput.value.trim());
    favoriteNameInput.value = "";
});

favoritesList.addEventListener("click", (e) => {
    const loadBtn = e.target.closest("[data-fav-load]");
    if (loadBtn) {
        const favs = getFavorites();
        const item = favs.find((f) => f.id === loadBtn.dataset.favLoad);
        if (!item) return;
        palette = item.colors.map((hex) => ({ hex, locked: false }));
        renderPalette();
        pushHistory();
        closeModal(favoritesModal);
        showToast(`Loaded "${item.name}"!`);
        return;
    }

    const delBtn = e.target.closest("[data-fav-delete]");
    if (delBtn) {
        deleteFavorite(delBtn.dataset.favDelete);
    }
});

// Close modals via close button or backdrop click
document.querySelectorAll(".modal-close").forEach((btn) => {
    btn.addEventListener("click", () => {
        closeModal(document.getElementById(btn.dataset.close));
    });
});

document.querySelectorAll(".modal-backdrop").forEach((backdrop) => {
    backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) closeModal(backdrop);
    });
});

// Image extraction via button & drag-and-drop
extractImgBtn.addEventListener("click", () => imageUploadInput.click());
imageUploadInput.addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (file) extractPaletteFromImage(file);
    imageUploadInput.value = "";
});

let dragFileDepth = 0;
dropZone.addEventListener("dragenter", (e) => {
    if (!e.dataTransfer || !Array.from(e.dataTransfer.types).includes("Files")) return;
    e.preventDefault();
    dragFileDepth += 1;
    dropZone.classList.add("drag-over");
});

dropZone.addEventListener("dragover", (e) => {
    if (!e.dataTransfer || !Array.from(e.dataTransfer.types).includes("Files")) return;
    e.preventDefault();
});

dropZone.addEventListener("dragleave", () => {
    dragFileDepth = Math.max(0, dragFileDepth - 1);
    if (dragFileDepth === 0) dropZone.classList.remove("drag-over");
});

dropZone.addEventListener("drop", (e) => {
    if (!e.dataTransfer || !e.dataTransfer.files || !e.dataTransfer.files.length) return;
    e.preventDefault();
    dragFileDepth = 0;
    dropZone.classList.remove("drag-over");
    const file = Array.from(e.dataTransfer.files).find((f) => f.type.startsWith("image/"));
    if (file) {
        extractPaletteFromImage(file);
    } else {
        showToast("Please drop a valid image file.", true);
    }
});

// Keyboard shortcuts
document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
        document.querySelectorAll(".modal-backdrop:not([hidden])").forEach(closeModal);
        return;
    }

    const isTypingTarget = ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName);
    const anyModalOpen = Boolean(document.querySelector(".modal-backdrop:not([hidden])"));
    if (anyModalOpen) return;

    if (e.code === "Space" && !isTypingTarget) {
        e.preventDefault();
        generatePalette();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !isTypingTarget) {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y" && !isTypingTarget) {
        e.preventDefault();
        redo();
    }
});

// ---------------- Swatch Interactions & Drag-and-Drop Reorder ----------------
paletteContainer.addEventListener("click", (e) => {
    const box = e.target.closest(".color-box");
    if (!box) return;
    const index = Number(box.dataset.index);

    const lockBtn = e.target.closest(".lock-btn");
    if (lockBtn) {
        e.stopPropagation();
        toggleLock(index);
        return;
    }

    const editBtn = e.target.closest(".edit-btn");
    if (editBtn) {
        box.querySelector(".color-picker-input").click();
        return;
    }

    const copyBtn = e.target.closest(".copy-btn");
    if (copyBtn) {
        copyColor(formatColor(palette[index].hex, currentFormat), copyBtn.querySelector("i"));
        return;
    }

    if (e.target.classList.contains("hex-input") && currentFormat !== "hex") {
        copyColor(formatColor(palette[index].hex, currentFormat), box.querySelector(".copy-btn i"));
        return;
    }

    if (e.target.closest(".color")) {
        copyColor(formatColor(palette[index].hex, currentFormat), box.querySelector(".copy-btn i"));
    }
});

paletteContainer.addEventListener("input", (e) => {
    if (!e.target.classList.contains("color-picker-input")) return;
    const box = e.target.closest(".color-box");
    const index = Number(box.dataset.index);
    const hex = e.target.value.toUpperCase();

    palette[index].hex = hex;
    updateSwatchLive(box, hex);
    updateDynamicSurfaces();
});

paletteContainer.addEventListener("change", (e) => {
    const box = e.target.closest(".color-box");
    if (!box) return;
    const index = Number(box.dataset.index);

    if (e.target.classList.contains("color-picker-input")) {
        pushHistory();
        syncHash();
        return;
    }

    if (e.target.classList.contains("hex-input") && currentFormat === "hex") {
        const normalized = normalizeHex(e.target.value);
        if (!normalized) {
            e.target.value = palette[index].hex;
            showToast("Enter a valid hex code (e.g. #4FC3F7).", true);
            return;
        }
        palette[index].hex = normalized;
        renderPalette();
        pushHistory();
    }
});

// HTML5 Drag & Drop reordering
paletteContainer.addEventListener("dragstart", (e) => {
    const box = e.target.closest(".color-box");
    if (!box) return;
    dragSourceIndex = Number(box.dataset.index);
    box.classList.add("dragging");
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", String(dragSourceIndex));
});

paletteContainer.addEventListener("dragover", (e) => {
    if (dragSourceIndex === null) return;
    const box = e.target.closest(".color-box");
    if (!box) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";

    paletteContainer.querySelectorAll(".color-box").forEach((b) => {
        b.classList.toggle("drag-target", b === box && Number(b.dataset.index) !== dragSourceIndex);
    });
});

paletteContainer.addEventListener("drop", (e) => {
    if (dragSourceIndex === null) return;
    const box = e.target.closest(".color-box");
    if (!box) return;
    e.preventDefault();

    const targetIndex = Number(box.dataset.index);
    if (targetIndex !== dragSourceIndex) {
        const [moved] = palette.splice(dragSourceIndex, 1);
        palette.splice(targetIndex, 0, moved);
        renderPalette();
        pushHistory();
    }
    clearDragState();
});

paletteContainer.addEventListener("dragend", clearDragState);

function clearDragState() {
    dragSourceIndex = null;
    paletteContainer.querySelectorAll(".color-box").forEach((b) => {
        b.classList.remove("dragging", "drag-target");
    });
}

// ---------------- Core Palette Actions ----------------
function generatePalette(initialCount) {
    const count = initialCount || palette.length || 5;
    const harmony = harmonySelect.value;
    const mood = moodSelect.value;

    const firstLocked = palette.find((c) => c.locked);
    const baseHue = firstLocked ? hexToHsl(firstLocked.hex).h : Math.floor(Math.random() * 360);
    const generated = generateHarmonyColors(baseHue, count, harmony, mood);

    palette = Array.from({ length: count }, (_, i) => {
        if (palette[i] && palette[i].locked) {
            return palette[i];
        }
        return { hex: generated[i], locked: false };
    });

    renderPalette();
    pushHistory();
}

function toggleLock(index) {
    palette[index].locked = !palette[index].locked;
    renderPalette();
}

function addColor() {
    if (palette.length >= MAX_COLORS) {
        showToast(`Maximum ${MAX_COLORS} colors.`, true);
        return;
    }

    const newHex = generateNextMatchingColor(palette, harmonySelect.value, moodSelect.value);
    palette.push({ hex: newHex, locked: false });
    renderPalette();
    pushHistory();
}

function removeColor() {
    if (palette.length <= MIN_COLORS) {
        showToast(`Minimum ${MIN_COLORS} colors.`, true);
        return;
    }

    palette.pop();
    renderPalette();
    pushHistory();
}

// ---------------- History (Undo / Redo) ----------------
function pushHistory() {
    const snapshot = palette.map((c) => ({ hex: c.hex, locked: c.locked }));
    history = history.slice(0, historyIndex + 1);
    history.push(snapshot);

    if (history.length > MAX_HISTORY) {
        history.shift();
    }
    historyIndex = history.length - 1;
    updateHistoryButtons();
}

function undo() {
    if (historyIndex <= 0) return;
    historyIndex -= 1;
    palette = history[historyIndex].map((c) => ({ hex: c.hex, locked: c.locked }));
    renderPalette();
    updateHistoryButtons();
}

function redo() {
    if (historyIndex >= history.length - 1) return;
    historyIndex += 1;
    palette = history[historyIndex].map((c) => ({ hex: c.hex, locked: c.locked }));
    renderPalette();
    updateHistoryButtons();
}

function updateHistoryButtons() {
    undoBtn.disabled = historyIndex <= 0;
    redoBtn.disabled = historyIndex >= history.length - 1;
}

// ---------------- Rendering & Dynamic Surfaces ----------------
function renderPalette() {
    const isHexMode = currentFormat === "hex";

    paletteContainer.innerHTML = palette
        .map((color, index) => {
            const wcag = getWcagInfo(color.hex);
            const toneClass = wcag.textHex === "#FFFFFF" ? "on-dark" : "on-light";
            const displayValue = formatColor(color.hex, currentFormat);

            return `
            <div class="color-box ${color.locked ? "locked" : ""}" data-index="${index}" draggable="true">
                <div class="color" style="background-color: ${color.hex};" title="Click to copy ${displayValue}">
                    <div class="swatch-top">
                        <span class="contrast-badge ${toneClass}" title="Best WCAG contrast ratio against ${wcag.againstLabel}">
                            ${wcag.ratio.toFixed(1)} ${wcag.grade}
                        </span>
                        <button
                            class="lock-btn ${toneClass}"
                            type="button"
                            title="${color.locked ? "Unlock color" : "Lock color"}"
                            aria-label="${color.locked ? "Unlock color" : "Lock color"}"
                            aria-pressed="${color.locked}"
                        >
                            <i class="fas ${color.locked ? "fa-lock" : "fa-lock-open"}"></i>
                        </button>
                    </div>
                    <div class="swatch-bottom">
                        <span class="copy-hint ${toneClass}">Click to copy</span>
                    </div>
                </div>
                <div class="color-info">
                    <div class="value-row">
                        <input
                            class="hex-input"
                            type="text"
                            value="${displayValue}"
                            ${isHexMode ? 'maxlength="7"' : "readonly"}
                            aria-label="${currentFormat.toUpperCase()} value for color ${index + 1}"
                            spellcheck="false"
                        />
                    </div>
                    <div class="card-actions">
                        <input
                            class="color-picker-input"
                            type="color"
                            value="${color.hex}"
                            tabindex="-1"
                            aria-hidden="true"
                        />
                        <button class="card-icon-btn drag-handle" type="button" title="Drag to reorder" aria-label="Drag to reorder">
                            <i class="fas fa-grip-vertical"></i>
                        </button>
                        <button class="card-icon-btn edit-btn" type="button" title="Pick color" aria-label="Pick color">
                            <i class="fas fa-eye-dropper"></i>
                        </button>
                        <button class="card-icon-btn copy-btn" type="button" title="Copy ${currentFormat.toUpperCase()}" aria-label="Copy ${currentFormat.toUpperCase()}">
                            <i class="far fa-copy"></i>
                        </button>
                    </div>
                </div>
            </div>
        `;
        })
        .join("");

    paletteCount.textContent = String(palette.length);
    removeColorBtn.disabled = palette.length <= MIN_COLORS;
    addColorBtn.disabled = palette.length >= MAX_COLORS;

    updateDynamicSurfaces();
    syncHash();
}

function updateSwatchLive(box, hex) {
    const wcag = getWcagInfo(hex);
    const toneClass = wcag.textHex === "#FFFFFF" ? "on-dark" : "on-light";

    box.querySelector(".color").style.backgroundColor = hex;
    box.querySelector(".hex-input").value = formatColor(hex, currentFormat);

    const badge = box.querySelector(".contrast-badge");
    badge.className = `contrast-badge ${toneClass}`;
    badge.textContent = `${wcag.ratio.toFixed(1)} ${wcag.grade}`;
    badge.title = `Best WCAG contrast ratio against ${wcag.againstLabel}`;

    const lockBtn = box.querySelector(".lock-btn");
    lockBtn.className = `lock-btn ${toneClass}`;

    const hint = box.querySelector(".copy-hint");
    hint.className = `copy-hint ${toneClass}`;
}

function updateDynamicSurfaces() {
    if (!palette.length) return;
    const root = document.documentElement;
    const pick = (i) => palette[i % palette.length].hex;

    root.style.setProperty("--bg-1", pick(0));
    root.style.setProperty("--bg-2", pick(1));
    root.style.setProperty("--bg-3", pick(2));
    root.style.setProperty("--bg-4", pick(3));

    if (!uiPreviewSection.hidden) updateLivePreview();
    if (!exportModal.hidden) updateExportCode();
}

function updateLivePreview() {
    if (!palette.length) return;
    const pick = (i) => palette[i % palette.length].hex;

    previewFrame.style.setProperty("--pv-1", pick(0));
    previewFrame.style.setProperty("--pv-2", pick(1));
    previewFrame.style.setProperty("--pv-3", pick(2));
    previewFrame.style.setProperty("--pv-4", pick(3));
    previewFrame.style.setProperty("--pv-5", pick(4));
    previewFrame.style.setProperty("--pv-1-text", getWcagInfo(pick(0)).textHex);
    previewFrame.style.setProperty("--pv-2-text", getWcagInfo(pick(1)).textHex);
    previewFrame.style.setProperty("--pv-3-text", getWcagInfo(pick(2)).textHex);

    pvSwatchCount.textContent = `${palette.length} Colors`;
    pvMiniDots.innerHTML = palette
        .map((c) => `<span class="pv-mini-dot" style="background-color: ${c.hex};" title="${c.hex}"></span>`)
        .join("");
}

// ---------------- Vision Simulator ----------------
function applyVisionFilter() {
    const mode = visionSelect.value;
    const classes = ["vision-protanopia", "vision-deuteranopia", "vision-tritanopia"];
    paletteContainer.classList.remove(...classes);
    previewFrame.classList.remove(...classes);

    if (mode !== "none") {
        const cls = `vision-${mode}`;
        paletteContainer.classList.add(cls);
        previewFrame.classList.add(cls);
    }
}

// ---------------- Dark / Light Card Theme ----------------
function loadTheme() {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === "dark") {
        document.body.classList.add("dark-theme");
        themeToggleBtn.innerHTML = '<i class="fas fa-sun"></i>';
    }
}

function toggleTheme() {
    const isDark = document.body.classList.toggle("dark-theme");
    themeToggleBtn.innerHTML = isDark ? '<i class="fas fa-sun"></i>' : '<i class="fas fa-moon"></i>';
    localStorage.setItem(THEME_KEY, isDark ? "dark" : "light");
}

// ---------------- Reset to Default ----------------
function resetToDefaults() {
    // Reset controls
    harmonySelect.value = "analogous";
    moodSelect.value = "balanced";
    currentFormat = "hex";
    formatSwitcher.querySelectorAll(".seg-btn").forEach((b) => {
        b.classList.toggle("active", b.dataset.format === "hex");
    });

    // Reset vision filter
    visionSelect.value = "none";
    applyVisionFilter();

    // Collapse live UI preview
    uiPreviewSection.hidden = true;
    previewToggleBtn.classList.remove("active");
    previewToggleBtn.setAttribute("aria-pressed", "false");

    // Reset card theme to light
    document.body.classList.remove("dark-theme");
    themeToggleBtn.innerHTML = '<i class="fas fa-moon"></i>';
    localStorage.removeItem(THEME_KEY);

    // Clear locks, history, and generate a fresh default 5-color palette
    palette = [];
    history = [];
    historyIndex = -1;
    generatePalette(5);

    showToast("Reset to defaults (favorites kept).");
}

// ---------------- Shareable URL Hash ----------------
function syncHash() {
    const hash = palette.map((c) => c.hex.slice(1)).join("-");
    if (hash && window.location.hash !== `#${hash}`) {
        historyReplaceHash(hash);
    }
}

function historyReplaceHash(hash) {
    try {
        window.history.replaceState(null, "", `#${hash}`);
    } catch {
        window.location.hash = hash;
    }
}

function readPaletteFromHash() {
    const raw = window.location.hash.replace(/^#/, "").trim();
    if (!raw) return null;
    const parts = raw.split("-").map((p) => normalizeHex(p));
    if (parts.length < MIN_COLORS || parts.length > MAX_COLORS || parts.some((p) => !p)) {
        return null;
    }
    return parts;
}

function copyShareLink() {
    syncHash();
    navigator.clipboard
        .writeText(window.location.href)
        .then(() => showToast("Shareable palette link copied!"))
        .catch(() => showToast("Failed to copy link.", true));
}

// ---------------- Export Modal & PNG Download ----------------
function updateExportCode() {
    const hexes = palette.map((c) => c.hex);

    if (currentExportTab === "css") {
        const lines = hexes.map((hex, i) => `  --color-${i + 1}: ${hex};`);
        exportCode.textContent = `:root {\n${lines.join("\n")}\n}`;
    } else if (currentExportTab === "tailwind") {
        const entries = hexes.map((hex, i) => `        palette${i + 1}: '${hex}',`);
        exportCode.textContent = `module.exports = {\n  theme: {\n    extend: {\n      colors: {\n${entries.join("\n")}\n      },\n    },\n  },\n};`;
    } else {
        const formatted = hexes.map((hex, i) => ({
            name: `color-${i + 1}`,
            hex,
            rgb: formatColor(hex, "rgb"),
            hsl: formatColor(hex, "hsl"),
            oklch: formatColor(hex, "oklch"),
        }));
        exportCode.textContent = JSON.stringify(formatted, null, 2);
    }
}

function downloadPalettePng() {
    const width = 1200;
    const height = 630;
    const headerH = 90;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#0f172a";
    ctx.fillRect(0, 0, width, height);

    const swatchW = width / palette.length;
    palette.forEach((c, i) => {
        const x = i * swatchW;
        ctx.fillStyle = c.hex;
        ctx.fillRect(x, 0, swatchW + 1, height - headerH);

        const wcag = getWcagInfo(c.hex);
        ctx.fillStyle = wcag.textHex;
        ctx.font = "bold 24px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(c.hex, x + swatchW / 2, height - headerH - 34);
    });

    ctx.fillStyle = "#f8fafc";
    ctx.font = "600 28px sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("Color Palette Generator", 40, height - 34);

    ctx.fillStyle = "#94a3b8";
    ctx.font = "400 18px sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(`${palette.length} Colors · ${harmonySelect.value}`, width - 40, height - 36);

    const link = document.createElement("a");
    link.download = `palette-${palette.map((c) => c.hex.slice(1)).join("-").slice(0, 32)}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
    showToast("Downloaded palette PNG!");
}

// ---------------- Favorites (localStorage) ----------------
function getFavorites() {
    try {
        const raw = localStorage.getItem(FAVORITES_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

function setFavorites(favs) {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(favs));
    updateFavoritesBadge();
}

function updateFavoritesBadge() {
    const count = getFavorites().length;
    favoritesCount.textContent = String(count);
    favoritesCount.hidden = count === 0;
}

function saveCurrentFavorite(name) {
    const favs = getFavorites();
    const label = name || `Palette #${favs.length + 1}`;
    favs.unshift({
        id: String(Date.now()),
        name: label,
        colors: palette.map((c) => c.hex),
    });
    setFavorites(favs);
    renderFavoritesList();
    showToast(`Saved "${label}" to Favorites!`);
}

function deleteFavorite(id) {
    const favs = getFavorites().filter((f) => f.id !== id);
    setFavorites(favs);
    renderFavoritesList();
    showToast("Removed from Favorites.");
}

function renderFavoritesList() {
    const favs = getFavorites();
    if (!favs.length) {
        favoritesList.innerHTML = '<p class="favorites-empty">No saved palettes yet. Save your current palette above!</p>';
        return;
    }

    favoritesList.innerHTML = favs
        .map(
            (fav) => `
            <div class="favorite-item">
                <div class="fav-meta">
                    <div class="fav-name">${escapeHtml(fav.name)}</div>
                    <div class="fav-strip">
                        ${fav.colors.map((hex) => `<span style="background-color: ${hex};" title="${hex}"></span>`).join("")}
                    </div>
                </div>
                <div class="fav-actions">
                    <button class="action-btn" type="button" data-fav-load="${fav.id}">Load</button>
                    <button class="icon-btn" type="button" data-fav-delete="${fav.id}" title="Delete" aria-label="Delete favorite">
                        <i class="far fa-trash-alt"></i>
                    </button>
                </div>
            </div>
        `
        )
        .join("");
}

function escapeHtml(str) {
    return str.replace(/[&<>"']/g, (ch) => {
        const map = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
        return map[ch];
    });
}

// ---------------- Image Color Extraction ----------------
function extractPaletteFromImage(file) {
    const url = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
        const canvas = document.createElement("canvas");
        const maxDim = 96;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));

        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);

        const targetCount = palette.length || 5;
        const extracted = getDominantColors(data, targetCount);

        if (!extracted.length) {
            showToast("Could not extract colors from this image.", true);
            return;
        }

        palette = extracted.map((hex) => ({ hex, locked: false }));
        renderPalette();
        pushHistory();
        showToast(`Extracted ${palette.length} colors from image!`);
    };

    img.onerror = () => {
        URL.revokeObjectURL(url);
        showToast("Failed to load image.", true);
    };

    img.src = url;
}

function getDominantColors(pixelData, count) {
    const buckets = new Map();

    // Quantize RGB into 24-unit buckets to group similar pixels
    for (let i = 0; i < pixelData.length; i += 4) {
        const a = pixelData[i + 3];
        if (a < 180) continue;

        const r = pixelData[i];
        const g = pixelData[i + 1];
        const b = pixelData[i + 2];

        const qr = Math.round(r / 24) * 24;
        const qg = Math.round(g / 24) * 24;
        const qb = Math.round(b / 24) * 24;
        const key = `${qr},${qg},${qb}`;

        const entry = buckets.get(key);
        if (entry) {
            entry.count += 1;
            entry.r += r;
            entry.g += g;
            entry.b += b;
        } else {
            buckets.set(key, { count: 1, r, g, b });
        }
    }

    const sorted = Array.from(buckets.values())
        .sort((a, b) => b.count - a.count)
        .map((e) => ({
            r: Math.round(e.r / e.count),
            g: Math.round(e.g / e.count),
            b: Math.round(e.b / e.count),
        }));

    const chosen = [];
    const minDist = 62;

    for (const c of sorted) {
        if (chosen.length >= count) break;
        const farEnough = chosen.every((p) => colorDistance(p, c) >= minDist);
        if (farEnough) chosen.push(c);
    }

    // Fill remaining slots if the image has very few distinct hues
    if (chosen.length < count) {
        for (const c of sorted) {
            if (chosen.length >= count) break;
            if (!chosen.some((p) => colorDistance(p, c) < 20)) {
                chosen.push(c);
            }
        }
    }

    return chosen.map((c) => rgbToHex(c.r, c.g, c.b));
}

function colorDistance(a, b) {
    return Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b);
}

// ---------------- Modals, Clipboard & Toast ----------------
function openModal(modalEl) {
    modalEl.hidden = false;
}

function closeModal(modalEl) {
    if (modalEl) modalEl.hidden = true;
}

function copyColor(value, iconElement) {
    navigator.clipboard
        .writeText(value)
        .then(() => {
            if (iconElement) showCopySuccess(iconElement);
            showToast(`Copied ${value}!`);
        })
        .catch(() => {
            showToast("Failed to copy color.", true);
        });
}

function showCopySuccess(iconElement) {
    iconElement.classList.remove("far", "fa-copy");
    iconElement.classList.add("fas", "fa-check");
    iconElement.style.color = "#16a34a";

    setTimeout(() => {
        iconElement.classList.remove("fas", "fa-check");
        iconElement.classList.add("far", "fa-copy");
        iconElement.style.color = "";
    }, 1500);
}

function showToast(message, isError = false) {
    toast.textContent = message;
    toast.classList.toggle("error", isError);
    toast.classList.add("show");

    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
        toast.classList.remove("show");
    }, 1700);
}

// ---------------- Color Generation & Harmony Math ----------------
function getMoodRanges(mood) {
    switch (mood) {
        case "pastel":
            return { sMin: 48, sMax: 72, lMin: 76, lMax: 88 };
        case "vibrant":
            return { sMin: 78, sMax: 96, lMin: 46, lMax: 60 };
        case "muted":
            return { sMin: 18, sMax: 42, lMin: 24, lMax: 46 };
        case "balanced":
        default:
            return { sMin: 52, sMax: 82, lMin: 36, lMax: 72 };
    }
}

function randomBetween(min, max) {
    return min + Math.random() * (max - min);
}

function generateHarmonyColors(baseHue, count, harmony, mood) {
    const { sMin, sMax, lMin, lMax } = getMoodRanges(mood);
    const colors = [];

    for (let i = 0; i < count; i++) {
        let h = baseHue;
        let s = randomBetween(sMin, sMax);
        let l = randomBetween(lMin, lMax);
        const t = count === 1 ? 0.5 : i / (count - 1);

        switch (harmony) {
            case "monochromatic":
                h = (baseHue + randomBetween(-4, 4) + 360) % 360;
                l = lMin + t * (lMax - lMin);
                s = Math.max(sMin, Math.min(sMax, s + randomBetween(-6, 6)));
                break;

            case "analogous":
                h = (baseHue + (i - Math.floor(count / 2)) * 22 + 360) % 360;
                l = Math.max(20, Math.min(90, lMin + t * (lMax - lMin) + randomBetween(-6, 6)));
                break;

            case "complementary": {
                const useComplement = i % 2 === 1;
                h = (baseHue + (useComplement ? 180 : 0) + randomBetween(-10, 10) + 360) % 360;
                l = Math.max(20, Math.min(90, lMin + t * (lMax - lMin)));
                break;
            }

            case "split-complementary": {
                const offsets = [0, 150, 210];
                h = (baseHue + offsets[i % offsets.length] + randomBetween(-8, 8) + 360) % 360;
                l = Math.max(20, Math.min(90, lMin + t * (lMax - lMin)));
                break;
            }

            case "triadic": {
                const offsets = [0, 120, 240];
                h = (baseHue + offsets[i % offsets.length] + randomBetween(-8, 8) + 360) % 360;
                l = Math.max(20, Math.min(90, lMin + t * (lMax - lMin)));
                break;
            }

            case "random":
            default:
                h = Math.floor(Math.random() * 360);
                break;
        }

        colors.push(hslToHex(h, s, l));
    }

    return colors;
}

function generateNextMatchingColor(existingPalette, harmony, mood) {
    const { sMin, sMax, lMin, lMax } = getMoodRanges(mood);
    const hslList = existingPalette.map((c) => hexToHsl(c.hex));
    const anchor = existingPalette.find((c) => c.locked) || existingPalette[0];
    const baseHue = hexToHsl(anchor.hex).h;
    const index = existingPalette.length;

    const avgSat = hslList.reduce((sum, c) => sum + c.s, 0) / hslList.length;
    const s = Math.max(sMin, Math.min(sMax, avgSat + randomBetween(-6, 6)));

    const existingLightness = hslList.map((c) => c.l);
    let l = randomBetween(lMin, lMax);
    let bestGap = -1;
    for (let attempt = 0; attempt < 8; attempt++) {
        const candidate = randomBetween(lMin, lMax);
        const minGap = Math.min(...existingLightness.map((el) => Math.abs(el - candidate)));
        if (minGap > bestGap) {
            bestGap = minGap;
            l = candidate;
        }
    }

    let h = baseHue;
    switch (harmony) {
        case "monochromatic":
            h = (baseHue + randomBetween(-3, 3) + 360) % 360;
            break;

        case "analogous": {
            const offsets = hslList.map((c) => ((c.h - baseHue + 540) % 360) - 180);
            const minOffset = Math.min(...offsets);
            const maxOffset = Math.max(...offsets);
            const nextOffset = Math.abs(maxOffset) <= Math.abs(minOffset) ? maxOffset + 18 : minOffset - 18;
            const clampedOffset = Math.max(-75, Math.min(75, nextOffset));
            h = (baseHue + clampedOffset + 360) % 360;
            break;
        }

        case "complementary":
            h = (baseHue + (index % 2 === 1 ? 180 : 0) + randomBetween(-6, 6) + 360) % 360;
            break;

        case "split-complementary": {
            const offsets = [0, 150, 210];
            h = (baseHue + offsets[index % offsets.length] + randomBetween(-6, 6) + 360) % 360;
            break;
        }

        case "triadic": {
            const offsets = [0, 120, 240];
            h = (baseHue + offsets[index % offsets.length] + randomBetween(-6, 6) + 360) % 360;
            break;
        }

        case "random":
        default:
            h = Math.floor(Math.random() * 360);
            break;
    }

    return hslToHex(h, s, l);
}

// ---------------- Format Conversion & WCAG Contrast ----------------
function formatColor(hex, format) {
    if (format === "hex") return hex.toUpperCase();
    const { r, g, b } = hexToRgb(hex);

    if (format === "rgb") {
        return `rgb(${r}, ${g}, ${b})`;
    }
    if (format === "hsl") {
        const { h, s, l } = hexToHsl(hex);
        return `hsl(${Math.round(h)}, ${Math.round(s)}%, ${Math.round(l)}%)`;
    }
    if (format === "oklch") {
        const { l, c, h } = rgbToOklch(r, g, b);
        return `oklch(${l.toFixed(2)} ${c.toFixed(3)} ${Math.round(h)})`;
    }
    return hex.toUpperCase();
}

function getWcagInfo(hex) {
    const whiteRatio = getContrastRatio(hex, "#FFFFFF");
    const darkRatio = getContrastRatio(hex, "#0F172A");

    const useWhite = whiteRatio >= darkRatio;
    const ratio = useWhite ? whiteRatio : darkRatio;
    let grade = "Fail";
    if (ratio >= 7) grade = "AAA";
    else if (ratio >= 4.5) grade = "AA";
    else if (ratio >= 3) grade = "AA+";

    return {
        textHex: useWhite ? "#FFFFFF" : "#0F172A",
        againstLabel: useWhite ? "white" : "dark slate",
        ratio,
        grade,
    };
}

function getContrastRatio(hex1, hex2) {
    const l1 = getRelativeLuminance(hex1);
    const l2 = getRelativeLuminance(hex2);
    const lighter = Math.max(l1, l2);
    const darker = Math.min(l1, l2);
    return (lighter + 0.05) / (darker + 0.05);
}

function getRelativeLuminance(hex) {
    const { r, g, b } = hexToRgb(hex);
    const toLinear = (v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function normalizeHex(raw) {
    const cleaned = raw.trim().replace(/^#/, "");
    if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
        return (
            "#" +
            cleaned
                .split("")
                .map((ch) => ch + ch)
                .join("")
                .toUpperCase()
        );
    }
    if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
        return "#" + cleaned.toUpperCase();
    }
    return null;
}

function hexToRgb(hex) {
    const clean = hex.replace("#", "");
    return {
        r: parseInt(clean.slice(0, 2), 16),
        g: parseInt(clean.slice(2, 4), 16),
        b: parseInt(clean.slice(4, 6), 16),
    };
}

function rgbToHex(r, g, b) {
    const toHex = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0").toUpperCase();
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function hslToHex(h, s, l) {
    const hue = ((h % 360) + 360) % 360;
    const sat = Math.max(0, Math.min(100, s)) / 100;
    const light = Math.max(0, Math.min(100, l)) / 100;

    const c = (1 - Math.abs(2 * light - 1)) * sat;
    const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
    const m = light - c / 2;

    let r = 0, g = 0, b = 0;
    if (hue < 60) [r, g, b] = [c, x, 0];
    else if (hue < 120) [r, g, b] = [x, c, 0];
    else if (hue < 180) [r, g, b] = [0, c, x];
    else if (hue < 240) [r, g, b] = [0, x, c];
    else if (hue < 300) [r, g, b] = [x, 0, c];
    else [r, g, b] = [c, 0, x];

    return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

function hexToHsl(hex) {
    const { r: r255, g: g255, b: b255 } = hexToRgb(hex);
    const r = r255 / 255;
    const g = g255 / 255;
    const b = b255 / 255;

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const d = max - min;
    let h = 0;
    const l = (max + min) / 2;
    const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));

    if (d !== 0) {
        if (max === r) h = ((g - b) / d) % 6;
        else if (max === g) h = (b - r) / d + 2;
        else h = (r - g) / d + 4;
        h = Math.round(h * 60);
        if (h < 0) h += 360;
    }

    return { h, s: s * 100, l: l * 100 };
}

function rgbToOklch(r255, g255, b255) {
    const toLin = (v) => {
        const s = v / 255;
        return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    const r = toLin(r255);
    const g = toLin(g255);
    const b = toLin(b255);

    const l_ = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m_ = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s_ = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);

    const L = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_;
    const A = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_;
    const B = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_;

    const C = Math.hypot(A, B);
    let H = (Math.atan2(B, A) * 180) / Math.PI;
    if (H < 0) H += 360;

    return { l: L, c: C, h: H };
}

init();
