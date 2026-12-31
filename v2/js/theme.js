// Живой фон: мягкие цветные пятна без filter: blur() и без анимации width/height.
// Мягкий край даёт статичная CSS-маска, а плавно меняются только цвет и transform.
// Это сохраняет прежнюю логику: независимые пятна, плавная смена цвета,
// перемещение, изменение размера и взаимное сложение через screen.

const COLOR_CONFIG = {
    minLightness: 30,
    maxLightness: 65,
    minSaturation: 60,
    maxSaturation: 100,
    minDuration: 8,
    maxDuration: 22
};

// Размер пятна в CSS — 110vmin, но заметная часть приходится на мягкий край
// (маска). Диапазон scale подобран так, чтобы видимый размер совпадал
// с прежними 40–90vmin + размытие.
const BLOB_MIN_SCALE = 40 / 92;
const BLOB_MAX_SCALE = 90 / 92;

const BASE_FADE_SECONDS = 15;
const BASE_INTERVAL_MS = 15000;

const reduceMotion = window.matchMedia
    ? window.matchMedia("(prefers-reduced-motion: reduce)")
    : { matches: false };

let blobs = [];
let baseLayers = [];
let activeBaseIndex = 0;
let baseBackgroundInterval = null;
let container = null;

const random = (min, max) => Math.random() * (max - min) + min;

function getRandomColor() {
    const hue = Math.floor(random(0, 360));
    const saturation = Math.floor(random(COLOR_CONFIG.minSaturation, COLOR_CONFIG.maxSaturation));
    const lightness = Math.floor(random(COLOR_CONFIG.minLightness, COLOR_CONFIG.maxLightness));

    return `hsl(${hue}, ${saturation}%, ${lightness}%)`;
}

function getRandomBlobState() {
    return {
        color: getRandomColor(),
        x: random(-20, 80),
        y: random(-20, 80),
        scale: random(BLOB_MIN_SCALE, BLOB_MAX_SCALE)
    };
}

function getRandomBaseColor() {
    const hue = Math.floor(random(0, 360));
    const saturation = Math.floor(random(40, 60));
    const lightness = Math.floor(random(5, 12));

    return `hsl(${hue}, ${saturation}%, ${lightness}%)`;
}

function applyBlobState(el, state) {
    el.style.backgroundColor = state.color;
    el.style.transform = `translate3d(${state.x}vw, ${state.y}vh, 0) scale(${state.scale.toFixed(3)})`;
}

function clearBlobTimer(blobObj) {
    if (blobObj.timeoutId) {
        clearTimeout(blobObj.timeoutId);
        blobObj.timeoutId = null;
    }
}

function cleanupBackground() {
    blobs.forEach(clearBlobTimer);
    blobs = [];

    if (baseBackgroundInterval) {
        clearInterval(baseBackgroundInterval);
        baseBackgroundInterval = null;
    }

    baseLayers = [];
    document.removeEventListener("visibilitychange", handleVisibilityChange);
}

// Инициализация фоновых пятен
export function initDynamicBackground() {
    cleanupBackground();

    container = document.getElementById("dynamic-background");
    if (!container) return;

    container.innerHTML = "";
    container.style.backgroundColor = "#0a0a1a";

    if (reduceMotion.matches) {
        initStaticBackground();
        return;
    }

    initBaseLayers();

    for (let i = 0; i < 4; i += 1) {
        const blob = document.createElement("div");
        blob.classList.add("bg-blob");
        container.appendChild(blob);

        const blobObj = {
            element: blob,
            timeoutId: null
        };

        blobs.push(blobObj);
        animateBlob(blobObj, true);
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);
}

function initStaticBackground() {
    container.style.backgroundColor = getRandomBaseColor();

    for (let i = 0; i < 4; i += 1) {
        const blob = document.createElement("div");
        blob.classList.add("bg-blob");
        blob.style.transition = "none";
        blob.style.opacity = "0.65";
        applyBlobState(blob, getRandomBlobState());
        container.appendChild(blob);
    }
}

function initBaseLayers() {
    for (let i = 0; i < 2; i += 1) {
        const layer = document.createElement("div");
        layer.className = "bg-base";
        container.appendChild(layer);
        baseLayers.push(layer);
    }

    baseLayers[0].style.backgroundColor = getRandomBaseColor();
    baseLayers[0].style.opacity = "1";
    baseLayers[1].style.opacity = "0";
    activeBaseIndex = 0;

    baseBackgroundInterval = setInterval(() => {
        if (!document.hidden) nextBaseColor();
    }, BASE_INTERVAL_MS);
}

// Кроссфейд двух одинаковых слоёв: меняется только opacity, без перерисовки
// всего экрана и без дорогого blur.
function nextBaseColor() {
    if (baseLayers.length < 2) return;

    const current = baseLayers[activeBaseIndex];
    const nextIndex = 1 - activeBaseIndex;
    const next = baseLayers[nextIndex];

    next.style.transition = "none";
    next.style.opacity = "0";
    next.style.backgroundColor = getRandomBaseColor();

    // Фиксируем стартовое состояние, чтобы браузер начал именно кроссфейд.
    void next.offsetWidth;

    next.style.transition = `opacity ${BASE_FADE_SECONDS}s ease-in-out`;
    next.style.opacity = "1";

    current.style.transition = `opacity ${BASE_FADE_SECONDS}s ease-in-out`;
    current.style.opacity = "0";

    activeBaseIndex = nextIndex;
}

function animateBlob(blobObj, immediate = false) {
    const el = blobObj.element;
    if (!el) return;

    const duration = random(COLOR_CONFIG.minDuration, COLOR_CONFIG.maxDuration);
    const nextState = getRandomBlobState();

    if (immediate) {
        // Первый кадр: сразу задаём случайное состояние (пятно видно без
        // задержки), фиксируем его reflow'ом и плавно уводим к следующему.
        // Без requestAnimationFrame: не зависим от троттлинга кадров в фоне.
        el.style.transition = "none";
        el.style.opacity = "";
        applyBlobState(el, getRandomBlobState());
        void el.offsetWidth;

        el.style.transition = `background-color ${duration}s ease-in-out, transform ${duration}s ease-in-out`;
        applyBlobState(el, nextState);
    } else {
        el.style.transition = `background-color ${duration}s ease-in-out, transform ${duration}s ease-in-out`;
        applyBlobState(el, nextState);
    }

    clearBlobTimer(blobObj);
    blobObj.timeoutId = setTimeout(() => {
        blobObj.timeoutId = null;
        if (!document.hidden) animateBlob(blobObj);
    }, duration * 1000);
}

function handleVisibilityChange() {
    if (document.hidden) {
        blobs.forEach(clearBlobTimer);
        if (baseBackgroundInterval) {
            clearInterval(baseBackgroundInterval);
            baseBackgroundInterval = null;
        }
        return;
    }

    if (baseLayers.length >= 2 && !baseBackgroundInterval) {
        baseBackgroundInterval = setInterval(() => {
            if (!document.hidden) nextBaseColor();
        }, BASE_INTERVAL_MS);
    }

    blobs.forEach((blobObj) => animateBlob(blobObj));
}

// Принудительная смена темы при выборе станции.
// Переход остаётся плавным: transform/цвет анимируются от текущего состояния.
export function setRandomTheme() {
    if (reduceMotion.matches) {
        blobs.forEach((blobObj) => {
            applyBlobState(blobObj.element, getRandomBlobState());
        });
        return;
    }

    blobs.forEach((blobObj) => {
        clearBlobTimer(blobObj);
        animateBlob(blobObj);
    });
}
