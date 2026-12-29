const generateBtn = document.getElementById("generate-btn");
const paletteContainer = document.querySelector(".palette-container");
const toast = document.getElementById("toast");
let toastTimer;

generateBtn.addEventListener("click", generatePalette);

document.addEventListener("keydown", (e) => {
    const isTypingTarget = ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName);
    if (e.code === "Space" && !isTypingTarget) {
        e.preventDefault();
        generatePalette();
    }
});

paletteContainer.addEventListener("click", function (e) {
    if (e.target.classList.contains("copy-btn")) {
        const hexValue = e.target.previousElementSibling.textContent;
        copyColor(hexValue, e.target);
    } else if (e.target.classList.contains("color")) {
        const colorInfo = e.target.nextElementSibling;
        const hexValue = colorInfo.querySelector(".hex-value").textContent;
        const copyBtn = colorInfo.querySelector(".copy-btn");
        copyColor(hexValue, copyBtn);
    }
});

function copyColor(hexValue, iconElement) {
    navigator.clipboard.writeText(hexValue)
        .then(() => {
            showCopySuccess(iconElement);
            showToast(`Copied ${hexValue}!`);
        })
        .catch(() => {
            showToast("Failed to copy color.", true);
        });
}

function showToast(message, isError = false) {
    if (!toast) return;
    toast.textContent = message;
    toast.classList.toggle("error", isError);
    toast.classList.add("show");

    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
        toast.classList.remove("show");
    }, 1500);
}

function showCopySuccess(element) {
    element.classList.remove("far", "fa-copy");
    element.classList.add("fas", "fa-check");
    element.style.color = "#48bb78";

    setTimeout(() => {
        element.classList.remove("fas", "fa-check");
        element.classList.add("far", "fa-copy");
        element.style.color = "";
    }, 1500);
}

function generatePalette() {
    const colors = [];

    for (let i = 0; i < 5; i++) {
        colors.push(generateRandomColor());
    }

    updatePaletteDisplay(colors);
}

function generateRandomColor() {
    const letters = "0123456789ABCDEF";
    let color = "#";

    for (let i = 0; i < 6; i++) {
        color += letters[Math.floor(Math.random() * 16)];
    }
    return color;
}

function updatePaletteDisplay(colors) {
    const colorBoxes = document.querySelectorAll(".color-box");

    colorBoxes.forEach((box, index) => {
        const color = colors[index];
        const colorDiv = box.querySelector(".color");
        const hexValue = box.querySelector(".hex-value");

        colorDiv.style.backgroundColor = color;
        hexValue.textContent = color;
    });
}

generatePalette();