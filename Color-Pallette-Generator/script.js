const MIN_COLORS = 3;
const MAX_COLORS = 8;
const MAX_HISTORY = 40;

const generateBtn = document.getElementById("generate-btn");
const undoBtn = document.getElementById("undo-btn");
const redoBtn = document.getElementById("redo-btn");
const harmonySelect = document.getElementById("harmony-select");
const moodSelect = document.getElementById("mood-select");
const addColorBtn = document.getElementById("add-color-btn");
const removeColorBtn = document.getElementById("remove-color-btn");
const paletteCount = document.getElementById("palette-count");
const paletteContainer = document.querySelector(".palette-container");
const toast = document.getElementById("toast");

let palette = [];
let history = [];
let historyIndex = -1;
let toastTimer;

// Event listeners
generateBtn.addEventListener("click", () => generatePalette());
undoBtn.addEventListener("click", undo);
redoBtn.addEventListener("click", redo);
addColorBtn.addEventListener("click", addColor);
removeColorBtn.addEventListener("click", removeColor);

harmonySelect.addEventListener("change", () => generatePalette());
moodSelect.addEventListener("change", () => generatePalette());

document.addEventListener("keydown", (e) => {
    const isTypingTarget = ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName);

    if (e.code === "Space" && !isTypingTarget) {
        e.preventDefault();
        generatePalette();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !isTypingTarget) {
        e.preventDefault();
        if (e.shiftKey) {
            redo();
        } else {
            undo();
        }
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y" && !isTypingTarget) {
        e.preventDefault();
        redo();
    }
});

// Delegated interactions inside palette cards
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
        copyColor(palette[index].hex, copyBtn.querySelector("i"));
        return;
    }

    if (e.target.closest(".color")) {
        const icon = box.querySelector(".copy-btn i");
        copyColor(palette[index].hex, icon);
    }
});

paletteContainer.addEventListener("input", (e) => {
    if (!e.target.classList.contains("color-picker-input")) return;
    const box = e.target.closest(".color-box");
    const index = Number(box.dataset.index);
    const hex = e.target.value.toUpperCase();

    palette[index].hex = hex;
    box.querySelector(".color").style.backgroundColor = hex;
    box.querySelector(".hex-input").value = hex;
    updateBackgroundColors();
});

paletteContainer.addEventListener("change", (e) => {
    const box = e.target.closest(".color-box");
    if (!box) return;
    const index = Number(box.dataset.index);

    if (e.target.classList.contains("color-picker-input")) {
        pushHistory();
        return;
    }

    if (e.target.classList.contains("hex-input")) {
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

// Core palette actions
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

function generateNextMatchingColor(existingPalette, harmony, mood) {
    const { sMin, sMax, lMin, lMax } = getMoodRanges(mood);
    const hslList = existingPalette.map((c) => hexToHsl(c.hex));
    const anchor = existingPalette.find((c) => c.locked) || existingPalette[0];
    const baseHue = hexToHsl(anchor.hex).h;
    const index = existingPalette.length;

    // Match the existing palette's saturation feel within the mood range
    const avgSat = hslList.reduce((sum, c) => sum + c.s, 0) / hslList.length;
    const s = Math.max(sMin, Math.min(sMax, avgSat + randomBetween(-6, 6)));

    // Choose a lightness inside the mood range that isn't too close to an existing swatch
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
            // Continue closely along the analogous arc around the anchor hue
            const offsets = hslList.map((c) => {
                let diff = ((c.h - baseHue + 540) % 360) - 180;
                return diff;
            });
            const minOffset = Math.min(...offsets);
            const maxOffset = Math.max(...offsets);
            const nextOffset = Math.abs(maxOffset) <= Math.abs(minOffset) ? maxOffset + 18 : minOffset - 18;
            const clampedOffset = Math.max(-75, Math.min(75, nextOffset));
            h = (baseHue + clampedOffset + 360) % 360;
            break;
        }

        case "complementary": {
            const useComplement = index % 2 === 1;
            h = (baseHue + (useComplement ? 180 : 0) + randomBetween(-6, 6) + 360) % 360;
            break;
        }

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

function removeColor() {
    if (palette.length <= MIN_COLORS) {
        showToast(`Minimum ${MIN_COLORS} colors.`, true);
        return;
    }

    palette.pop();
    renderPalette();
    pushHistory();
}

// History (Undo / Redo)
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

// Rendering & Dynamic Background
function renderPalette() {
    paletteContainer.innerHTML = palette
        .map(
            (color, index) => `
            <div class="color-box ${color.locked ? "locked" : ""}" data-index="${index}">
                <div class="color" style="background-color: ${color.hex};" title="Click to copy ${color.hex}">
                    <button
                        class="lock-btn"
                        type="button"
                        title="${color.locked ? "Unlock color" : "Lock color"}"
                        aria-label="${color.locked ? "Unlock color" : "Lock color"}"
                        aria-pressed="${color.locked}"
                    >
                        <i class="fas ${color.locked ? "fa-lock" : "fa-lock-open"}"></i>
                    </button>
                    <span class="copy-hint">Click to copy</span>
                </div>
                <div class="color-info">
                    <input
                        class="hex-input"
                        type="text"
                        value="${color.hex}"
                        maxlength="7"
                        aria-label="Hex value for color ${index + 1}"
                        spellcheck="false"
                    />
                    <div class="card-actions">
                        <input
                            class="color-picker-input"
                            type="color"
                            value="${color.hex}"
                            tabindex="-1"
                            aria-hidden="true"
                        />
                        <button class="card-icon-btn edit-btn" type="button" title="Pick color" aria-label="Pick color">
                            <i class="fas fa-eye-dropper"></i>
                        </button>
                        <button class="card-icon-btn copy-btn" type="button" title="Copy hex" aria-label="Copy hex">
                            <i class="far fa-copy"></i>
                        </button>
                    </div>
                </div>
            </div>
        `
        )
        .join("");

    paletteCount.textContent = String(palette.length);
    removeColorBtn.disabled = palette.length <= MIN_COLORS;
    addColorBtn.disabled = palette.length >= MAX_COLORS;

    updateBackgroundColors();
}

function updateBackgroundColors() {
    if (!palette.length) return;
    const root = document.documentElement;
    const pick = (i) => palette[i % palette.length].hex;

    root.style.setProperty("--bg-1", pick(0));
    root.style.setProperty("--bg-2", pick(1));
    root.style.setProperty("--bg-3", pick(2));
    root.style.setProperty("--bg-4", pick(3));
}

// Clipboard & toast
function copyColor(hexValue, iconElement) {
    navigator.clipboard
        .writeText(hexValue)
        .then(() => {
            if (iconElement) showCopySuccess(iconElement);
            showToast(`Copied ${hexValue}!`);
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
    }, 1600);
}

// Color math & Harmony generators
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

    const toHex = (v) =>
        Math.round((v + m) * 255)
            .toString(16)
            .padStart(2, "0")
            .toUpperCase();

    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function hexToHsl(hex) {
    const clean = hex.replace("#", "");
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;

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

// Start with a cohesive 5-color palette
generatePalette(5);
