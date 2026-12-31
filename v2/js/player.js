import { Icons } from "./icons.js?v=20261231";
import { Haptics } from "./interactions.js?v=20261231";
import { setPlaybackVolume } from "./audio.js?v=20261231";
import { setPlaybackState, cancelPendingPlayback, resetSelectedStationUI } from "./playback.js?v=20261231";

export function initPlayer({ radioPlayer, btnPlay, btnStop, volumeSlider, volumeIcon, timerDisplay }) {

    function formatTime(seconds) {
        const m = Math.floor(seconds / 60);
        const s = Math.floor(seconds % 60);
        return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    }

    function updatePlayButton() {
        const isPlaying = !radioPlayer.paused;

        if (!isPlaying) {
            btnPlay.innerHTML = Icons.play;
            btnPlay.style.paddingLeft = "4px";
            btnPlay.title = "Воспроизвести";
            btnPlay.setAttribute("aria-label", "Воспроизвести");
        } else {
            btnPlay.innerHTML = Icons.pause;
            btnPlay.style.paddingLeft = "0";
            btnPlay.title = "Пауза";
            btnPlay.setAttribute("aria-label", "Пауза");
        }
    }

    btnStop.innerHTML = Icons.stop;

    function updateVolumeIcon() {
        const vol = radioPlayer.volume;
        if (vol === 0 || radioPlayer.muted) {
            volumeIcon.innerHTML = Icons.volumeMute;
        } else if (vol < 0.5) {
            volumeIcon.innerHTML = Icons.volumeLow;
        } else {
            volumeIcon.innerHTML = Icons.volumeHigh;
        }

        volumeIcon.classList.remove('pulse-anim');
        void volumeIcon.offsetWidth;
        volumeIcon.classList.add('pulse-anim');
    }

    function clearPlayerSource() {
        cancelPendingPlayback();
        radioPlayer.pause();
        radioPlayer.removeAttribute("src");
        radioPlayer.load();
        timerDisplay.textContent = "00:00";
        updatePlayButton();
    }

    btnPlay.addEventListener("click", () => {
        const state = document.body.dataset.playback;

        // Клик по ▶/❚❚ во время «Подключение…» отменяет запуск:
        // станция не должна зазвучать против воли пользователя.
        if (state === "loading") {
            clearPlayerSource();
            setPlaybackState("idle");
            return;
        }

        if (!radioPlayer.src) {
            alert("Сначала выберите радиостанцию из меню!");
            return;
        }

        if (radioPlayer.paused) {
            radioPlayer.play().catch(error => {
                // AbortError/InvalidStateError — штатный результат быстрой паузы или смены источника.
                if (error && (error.name === "AbortError" || error.name === "InvalidStateError")) {
                    return;
                }
                if (document.body.dataset.playback === "loading") {
                    return;
                }
                console.error("Ошибка воспроизведения:", error);
                setPlaybackState("error");
            });
        } else {
            radioPlayer.pause();
        }
    });

    btnStop.addEventListener("click", () => {
        const state = document.body.dataset.playback;

        // Стоп во время подключения или после ошибки: отменяем запуск и сбрасываем
        // неработающий источник, а не показываем «Пауза · нажмите ▶».
        if (state === "loading" || state === "error" || state === "idle") {
            if (!radioPlayer.src && state === "idle") {
                return;
            }
            clearPlayerSource();
            resetSelectedStationUI();
            setPlaybackState("idle");
            return;
        }

        if (!radioPlayer.src) {
            return;
        }

        // «Стоп» реально останавливает поток: отключаем источник,
        // а не оставляем поток продолжать качаться в фоне.
        radioPlayer.pause();
        try {
            radioPlayer.currentTime = 0;
        } catch (error) {
            // Живые потоки часто не поддерживают seek — таймер всё равно сбрасываем.
        }
        radioPlayer.removeAttribute("src");
        radioPlayer.load();
        timerDisplay.textContent = "00:00";
        updatePlayButton();
        resetSelectedStationUI();
        setPlaybackState("idle");
    });

    // v2: заполнение полосы громкости до положения бегунка
    function syncSliderFill() {
        const v = radioPlayer.muted ? 0 : (Number(radioPlayer.volume) || 0);
        volumeSlider.style.setProperty("--vol", Math.round(v * 100) + "%");
    }

    volumeSlider.addEventListener("input", (e) => {
        radioPlayer.volume = e.target.value;
        radioPlayer.muted = false;
        setPlaybackVolume(radioPlayer.volume, radioPlayer.muted);
        syncSliderFill();

        if (Math.random() > 0.7) Haptics.light();

        updateVolumeIcon();
    });

    let lastVolume = 1;
    volumeIcon.addEventListener("click", () => {
        if (radioPlayer.muted || radioPlayer.volume === 0) {
            radioPlayer.muted = false;
            radioPlayer.volume = lastVolume || 0.5;
            volumeSlider.value = radioPlayer.volume;
        } else {
            lastVolume = radioPlayer.volume;
            radioPlayer.muted = true;
            radioPlayer.volume = 0;
            volumeSlider.value = 0;
        }
        setPlaybackVolume(radioPlayer.volume, radioPlayer.muted);
        updateVolumeIcon();
    });

    radioPlayer.addEventListener("play", updatePlayButton);

    // «В эфире» включаем только когда поток реально зазвучал (событие playing).
    // Во время подключения новой станции статус остаётся «loading» до commit в playback.js.
    radioPlayer.addEventListener("playing", () => {
        updatePlayButton();
        if (document.body.dataset.playback !== "loading") {
            setPlaybackState("playing");
        }
    });

    radioPlayer.addEventListener("pause", () => {
        updatePlayButton();
        const state = document.body.dataset.playback;
        // Пауза от «Стоп» (после удаления src) не должна переключать idle обратно на paused.
        if (state === "playing" || state === "paused") {
            setPlaybackState("paused");
        }
    });

    radioPlayer.addEventListener("ended", () => {
        updatePlayButton();
        if (document.body.dataset.playback === "playing") {
            setPlaybackState("paused");
        }
    });

    radioPlayer.addEventListener("error", () => {
        updatePlayButton();
        const state = document.body.dataset.playback;
        // Ошибку при подключении обрабатывает playback.js (с проверкой актуальности
        // запроса). Здесь ловим только сбой уже выбранного/играющего потока.
        if (state === "playing" || state === "paused") {
            setPlaybackState("error");
        }
    });

    radioPlayer.addEventListener("volumechange", () => {
        volumeSlider.value = radioPlayer.volume;
        setPlaybackVolume(radioPlayer.volume, radioPlayer.muted);
        syncSliderFill();
    });

    radioPlayer.addEventListener("timeupdate", () => {
        if (!radioPlayer.paused) {
            timerDisplay.textContent = formatTime(radioPlayer.currentTime);
        }
    });

    updatePlayButton();
    updateVolumeIcon();
    syncSliderFill();
}
