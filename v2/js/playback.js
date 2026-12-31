import { setupAudioAnalyser, resumeAudioContext, waitForMediaReady, syncVolumeToGain } from "./audio.js?v=20261119";

function updateSelectedStationUI({ openMenu, radioLogo, stationName, stationLogo }) {
    if (openMenu) {
        const btnTextSpan = openMenu.querySelector(".btn-text");
        if (btnTextSpan && stationName) {
            btnTextSpan.textContent = stationName;
        }
    }

    // v2: название станции крупно в hero-карточке, подпись меняется на «в эфире»
    const titleEl = document.getElementById("station-title");
    if (titleEl && stationName) {
        titleEl.textContent = stationName;
    }
    const metaEl = document.getElementById("station-meta");
    if (metaEl) {
        metaEl.textContent = "Прямой эфир · онлайн-радио";
    }

    if (!radioLogo) {
        return;
    }

    const logoImg = radioLogo.querySelector("img");
    const logoPlaceholder = radioLogo.querySelector(".logo-placeholder");

    radioLogo.style.display = "flex";

    if (stationLogo && logoImg) {
        logoImg.src = stationLogo;
        logoImg.style.display = "block";
        if (logoPlaceholder) {
            logoPlaceholder.style.display = "none";
        }
    } else if (logoImg) {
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

    radioPlayer.crossOrigin = "anonymous";
    radioPlayer.preload = "metadata";

    updateSelectedStationUI({
        openMenu,
        radioLogo,
        stationName,
        stationLogo
    });

    radioPlayer.src = stationUrl;
    radioPlayer.load();

    await waitForMediaReady(radioPlayer);

    setupAudioAnalyser(radioPlayer);
    await resumeAudioContext();
    syncVolumeToGain(radioPlayer);

    try {
        await radioPlayer.play();
    } catch (error) {
        console.error("Ошибка воспроизведения аудио:", error);
        throw error;
    }

    if (typeof setRandomTheme === "function") {
        setRandomTheme();
    }

    if (typeof startEqualizer === "function") {
        startEqualizer();
    }

    return true;
}
