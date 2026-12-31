const frequencyRanges = [
    { from: 20, to: 250 },
    { from: 250, to: 500 },
    { from: 500, to: 2000 },
    { from: 2000, to: 8000 },
    { from: 8000, to: 20000 }
];

const levelScaleFactor = 0.8;
const EMPTY_TRANSFORM = "scaleY(0)";

export function initEqualizer({ radioPlayer, columns, getAnalyser, getAudioContext }) {
    let animationFrameId = null;
    let isRunning = false;

    let dataArray = null;
    let ranges = null;
    let cachedAnalyser = null;
    let cachedSampleRate = 0;

    const lastValues = new Array(columns.length).fill(-1);

    function clearColumns() {
        columns.forEach((column, index) => {
            if (lastValues[index] === 0) return;
            lastValues[index] = 0;
            // scaleY вместо height: столбик растёт только через transform и не вызывает layout.
            column.style.transform = EMPTY_TRANSFORM;
        });
    }

    // Буфер и границы частот считаем один раз, а не на каждом кадре.
    function prepare(analyser, audioContext) {
        if (analyser === cachedAnalyser && audioContext.sampleRate === cachedSampleRate && ranges) {
            return;
        }

        cachedAnalyser = analyser;
        cachedSampleRate = audioContext.sampleRate;
        dataArray = new Uint8Array(analyser.frequencyBinCount);

        const nyquist = audioContext.sampleRate / 2;
        ranges = frequencyRanges.map((range) => {
            const fromBin = Math.max(0, Math.floor((range.from / nyquist) * analyser.frequencyBinCount));
            const toBin = Math.min(
                analyser.frequencyBinCount,
                Math.ceil((range.to / nyquist) * analyser.frequencyBinCount)
            );
            return { fromBin, toBin: Math.max(fromBin + 1, toBin) };
        });
    }

    function updateEqualizer() {
        if (!isRunning) {
            animationFrameId = null;
            return;
        }

        // На паузе не крутим requestAnimationFrame вхолостую.
        if (!radioPlayer || radioPlayer.paused) {
            clearColumns();
            isRunning = false;
            animationFrameId = null;
            return;
        }

        const analyser = getAnalyser();
        const audioContext = getAudioContext();

        if (!analyser || !audioContext) {
            clearColumns();
            animationFrameId = window.requestAnimationFrame(updateEqualizer);
            return;
        }

        prepare(analyser, audioContext);
        analyser.getByteFrequencyData(dataArray);

        for (let index = 0; index < columns.length; index += 1) {
            const range = ranges[index] || ranges[ranges.length - 1];
            let sum = 0;
            let count = 0;

            for (let i = range.fromBin; i < range.toBin; i += 1) {
                sum += dataArray[i];
                count += 1;
            }

            const avg = count > 0 ? sum / count : 0;
            let percent = (avg / 255) * 100 * levelScaleFactor;
            percent = Math.min(percent, 95);

            // Пишем в DOM только при заметном изменении: визуально то же самое,
            // но меньше лишних style/layout операций.
            if (Math.abs(percent - lastValues[index]) < 0.5) {
                continue;
            }

            lastValues[index] = percent;
            columns[index].style.transform = `scaleY(${(percent / 100).toFixed(3)})`;
        }

        animationFrameId = window.requestAnimationFrame(updateEqualizer);
    }

    function startEqualizer() {
        if (isRunning) {
            return;
        }

        isRunning = true;
        updateEqualizer();
    }

    function stopEqualizer() {
        isRunning = false;
        if (animationFrameId !== null) {
            window.cancelAnimationFrame(animationFrameId);
            animationFrameId = null;
        }
        clearColumns();
    }

    if (radioPlayer) {
        radioPlayer.addEventListener("play", startEqualizer);
        radioPlayer.addEventListener("pause", stopEqualizer);
    }

    return { startEqualizer, stopEqualizer };
}
