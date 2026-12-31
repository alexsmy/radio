import { setupAudioAnalyser, resumeAudioContext, waitForMediaReady, syncVolumeToGain } from "./audio.js?v=20261231";
import { resolveStationLogo, FALLBACK_STATION_LOGO } from "./favorites.js?v=20261231";

const PLAYBACK_COPY = {
    idle: {
        eyebrow: "Выберите станцию",
        meta: "Выберите станцию, чтобы начать прослушивание"
    },
    loading: {
        eyebrow: "Подключение к потоку",
        meta: "Подключаемся к потоку…"
    },
    playing: {
        eyebrow: "Сейчас в эфире",
        meta: "Прямой эфир"
    },
    paused: {
        eyebrow: "Пауза",
        meta: "Пауза · нажмите ▶, чтобы продолжить"
    },
    error: {
        eyebrow: "Поток недоступен",
        meta: "Не удалось запустить поток. Попробуйте другую станцию."
    }
};

// Текст для скринридера (живой регион #playback-status).
const PLAYBACK_LIVE_COPY = {
    idle: "Станция не выбрана",
    loading: "Подключение к потоку",
    playing: "Сейчас в эфире",
    paused: "Пауза",
    error: "Поток недоступен"
};

const PLAY_START_TIMEOUT_MS = 15000;

let playbackRequestId = 0;

/**
 * Отменяет текущий запуск станции (если он ещё в процессе).
 * Вызывается при «Стоп» / отмене во время «Подключение…».
 */
export function cancelPendingPlayback() {
    playbackRequestId += 1;
}

/** Возвращает hero к нейтральному состоянию (нет станции, логотипа и арт-колонки). */
export function resetSelectedStationUI() {
    const titleEl = document.getElementById("station-title");
    if (titleEl) {
        titleEl.textContent = "Vibe Radio";
        titleEl.removeAttribute("title");
    }

    const btnText = document.querySelector("#open-menu .btn-text");
    if (btnText) {
        btnText.textContent = "Выбрать станцию";
    }

    const radioLogo = document.getElementById("radio-logo");
    if (radioLogo) {
        radioLogo.style.display = "none";
        const logoImg = radioLogo.querySelector("img");
        if (logoImg) {
            logoImg.onerror = null;
            logoImg.removeAttribute("src");
            logoImg.alt = "";
            logoImg.style.display = "none";
        }
        const logoPlaceholder = radioLogo.querySelector(".logo-placeholder");
        if (logoPlaceholder) {
            logoPlaceholder.style.display = "flex";
        }
    }

    document.body.classList.remove("has-station");
}

/**
 * Единая точка смены статуса плеера.
 * Статусы «В эфире» / «Сейчас в эфире» / «Прямой эфир» показываются только
 * при state === "playing" (активный поток), а не по факту загрузки страницы.
 */
export function setPlaybackState(state) {
    const copy = PLAYBACK_COPY[state];
    if (!copy || !document.body) {
        return;
    }

    document.body.dataset.playback = state;

    const eyebrowLabel = document.getElementById("eyebrow-label");
    if (eyebrowLabel) {
        eyebrowLabel.textContent = copy.eyebrow;
    }

    const metaEl = document.getElementById("station-meta");
    if (metaEl) {
        metaEl.textContent = copy.meta;
    }

    const liveStatus = document.getElementById("playback-status");
    if (liveStatus) {
        liveStatus.textContent = PLAYBACK_LIVE_COPY[state] || "";
    }

    // При смене станции/ошибке/сбросе старый таймер не должен оставаться на табло.
    if (state === "loading" || state === "idle" || state === "error") {
        const timerEl = document.getElementById("player-timer");
        if (timerEl) {
            timerEl.textContent = "00:00";
        }
    }
}

/**
 * Запуск play() с ограничением по времени: «зависший» поток не должен
 * держать статус «Подключение…» и блокировать кнопку запуска бесконечно.
 */
function playWithTimeout(radioPlayer) {
    return new Promise((resolve, reject) => {
        let settled = false;
        const timerId = window.setTimeout(() => {
            if (settled) {
                return;
            }
            settled = true;
            try {
                radioPlayer.pause();
            } catch (error) {
                // Игнорируем: элемент мог быть уже сброшен.
            }
            const timeoutError = new Error("Поток не ответил вовремя");
            timeoutError.name = "TimeoutError";
            reject(timeoutError);
        }, PLAY_START_TIMEOUT_MS);

        radioPlayer.play().then(
            (value) => {
                if (settled) {
                    return;
                }
                settled = true;
                window.clearTimeout(timerId);
                resolve(value);
            },
            (error) => {
                if (settled) {
                    return;
                }
                settled = true;
                window.clearTimeout(timerId);
                reject(error);
            }
        );
    });
}

function updateSelectedStationUI({ openMenu, radioLogo, stationName, stationLogo }) {
    if (openMenu) {
        const btnTextSpan = openMenu.querySelector(".btn-text");
        if (btnTextSpan && stationName) {
            btnTextSpan.textContent = stationName;
        }
    }

    const titleEl = document.getElementById("station-title");
    if (titleEl && stationName) {
        titleEl.textContent = stationName;
        // Полное название доступно по наведению, даже если оно обрезано по строкам.
        titleEl.title = stationName;
    }

    if (!radioLogo) {
        return;
    }

    const logoImg = radioLogo.querySelector("img");
    const logoPlaceholder = radioLogo.querySelector(".logo-placeholder");

    radioLogo.style.display = "flex";
    // Арт-колонка появляется только после выбора станции (как логотип в v1).
    document.body.classList.add("has-station");

    if (stationLogo && logoImg) {
        logoImg.onerror = () => {
            logoImg.style.display = "none";
            if (logoPlaceholder) {
                logoPlaceholder.style.display = "flex";
            }
        };
        logoImg.src = stationLogo;
        logoImg.alt = stationName
            ? `Логотип станции ${stationName}`
            : "Логотип станции";
        logoImg.style.display = "block";
        if (logoPlaceholder) {
            logoPlaceholder.style.display = "none";
        }
    } else if (logoImg) {
        logoImg.onerror = null;
        logoImg.removeAttribute("src");
        logoImg.alt = "";
        logoImg.style.display = "none";
        if (logoPlaceholder) {
            logoPlaceholder.style.display = "flex";
        }
    }
}

export async function startStationPlayback({
    radioPlayer,
    stationUrl,
    stationName,
    stationLogo,
    radioLogo,
    openMenu,
    setRandomTheme,
    startEqualizer
}) {
    if (!radioPlayer || !stationUrl) {
        return false;
    }

    const requestId = ++playbackRequestId;

    // Пока идёт подключение, «В эфире» ещё не показываем — только «Подключение…».
    setPlaybackState("loading");

    radioPlayer.crossOrigin = "anonymous";
    radioPlayer.preload = "metadata";
    radioPlayer.src = stationUrl;
    radioPlayer.load();

    // Важно для iOS Safari: граф Web Audio и play() запускаются синхронно
    // в обработчике жеста пользователя, до любых await.
    setupAudioAnalyser(radioPlayer);
    const resumePromise = resumeAudioContext();
    const playPromise = playWithTimeout(radioPlayer);
    playPromise.catch(() => {});
    try {
        await waitForMediaReady(radioPlayer);
        if (requestId !== playbackRequestId) {
            return false;
        }

        await resumePromise;
        if (requestId !== playbackRequestId) {
            return false;
        }

        syncVolumeToGain(radioPlayer);
        await playPromise;
        if (requestId !== playbackRequestId) {
            return false;
        }
    } catch (error) {
        if (requestId !== playbackRequestId) {
            // Пользователь уже выбрал другую станцию или отменил запуск — запрос устарел.
            return false;
        }
        if (error && (error.name === "AbortError" || error.name === "InvalidStateError")) {
            // Штатная отмена (пауза/стоп/смена источника) — это не ошибка потока.
            if (document.body.dataset.playback === "loading") {
                setPlaybackState("idle");
            }
            return false;
        }
        // Станция не запустилась: не оставляем на экране данные предыдущей станции.
        resetSelectedStationUI();
        setPlaybackState("error");
        console.error("Ошибка воспроизведения аудио:", error);
        throw error;
    }

    // Станция считается выбранной только после реального старта потока.
    const resolvedLogo = resolveStationLogo({
        name: stationName,
        url: stationUrl,
        logo: stationLogo
    });
    updateSelectedStationUI({
        openMenu,
        radioLogo,
        stationName,
        // Если своего логотипа нет — показываем встроенную заглушку-плейсхолдер,
        // а не картинку data-URI.
        stationLogo: resolvedLogo === FALLBACK_STATION_LOGO ? "" : resolvedLogo
    });
    setPlaybackState("playing");

    if (typeof setRandomTheme === "function") {
        setRandomTheme();
    }

    if (typeof startEqualizer === "function") {
        startEqualizer();
    }

    return true;
}
