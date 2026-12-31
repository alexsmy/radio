import { Icons } from "./icons.js?v=20261231";
import { Haptics } from "./interactions.js?v=20261231";
import { startStationPlayback } from "./playback.js?v=20261231";
import { FALLBACK_STATION_LOGO } from "./favorites.js?v=20261231";

const MAX_RESULTS = 60;
const STAGGER_LIMIT = 12;
const EAGER_IMAGE_LIMIT = 8;

function getSafeLogoUrl(value) {
    const raw = String(value || "").trim();
    if (!raw) {
        return FALLBACK_STATION_LOGO;
    }
    if (/^https?:\/\//i.test(raw) || /^data:image\//i.test(raw)) {
        return raw;
    }
    if (raw.startsWith("//")) {
        return `https:${raw}`;
    }
    return FALLBACK_STATION_LOGO;
}

export function initSearch({
    searchButton,
    searchModal,
    searchInput,
    searchStart,
    searchResults,
    closeModal,
    resetDefault,
    radioPlayer,
    loadFavorites,
    addFavorite,
    removeFavorite,
    renderFavorites,
    resetFavorites,

    radioLogo,
    openMenu,
    startEqualizer
}) {
    const modalContent = searchModal.querySelector(".glass-modal-content");
    const announcer = document.getElementById("search-announcer");
    let lastFocused = null;
    let searchRequestId = 0;

    function announce(text) {
        if (announcer) {
            announcer.textContent = text || "";
        }
    }

    function isModalOpen() {
        return searchModal.classList.contains("show");
    }

    function getFocusableItems() {
        if (!modalContent) {
            return [];
        }
        return [...modalContent.querySelectorAll('button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])')]
            // Строки с content-visibility:auto могут не иметь боксов, пока не попали
            // в зону отрисовки, но кнопки в них всё равно доступны с клавиатуры.
            .filter((el) => el.getClientRects().length > 0 || el.closest(".search-result"));
    }

    function openSearch() {
        if (isModalOpen()) {
            return;
        }
        lastFocused = document.activeElement instanceof HTMLElement
            ? document.activeElement
            : searchButton;

        searchModal.classList.add("show");
        searchModal.setAttribute("aria-hidden", "false");
        document.body.classList.add("search-open");
        searchInput.focus({ preventScroll: true });
    }

    function closeSearch({ restoreFocus = true } = {}) {
        if (!isModalOpen()) {
            return;
        }

        searchModal.classList.remove("show");
        searchModal.setAttribute("aria-hidden", "true");
        document.body.classList.remove("search-open");

        if (restoreFocus) {
            const target = lastFocused && document.contains(lastFocused)
                ? lastFocused
                : searchButton;
            target.focus({ preventScroll: true });
        }
    }

    searchButton.addEventListener("click", openSearch);
    closeModal.addEventListener("click", () => closeSearch());

    searchModal.addEventListener("click", (e) => {
        if (e.target === searchModal) {
            closeSearch();
        }
    });

    document.addEventListener("keydown", (event) => {
        if (!isModalOpen()) {
            return;
        }

        if (event.key === "Escape") {
            event.preventDefault();
            closeSearch();
            return;
        }

        if (event.key !== "Tab") {
            return;
        }

        const focusable = getFocusableItems();
        if (focusable.length === 0) {
            event.preventDefault();
            return;
        }

        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        const active = document.activeElement;

        if (event.shiftKey) {
            if (active === first || !searchModal.contains(active)) {
                event.preventDefault();
                last.focus();
            }
        } else if (active === last || !searchModal.contains(active)) {
            event.preventDefault();
            first.focus();
        }
    });

    searchInput.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
            event.preventDefault();
            searchStart.click();
        }
    });

    function setStatus(text, modifier = "") {
        const status = document.createElement("p");
        status.className = "search-status" + (modifier ? ` search-status--${modifier}` : "");
        status.textContent = text;
        searchResults.replaceChildren(status);
        searchResults.scrollTop = 0;
        announce(text);
    }

    function makeActionButton(className, icon, label, title) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = `action-btn ${className}`;
        button.title = title;
        button.setAttribute("aria-label", label);
        button.innerHTML = icon;
        return button;
    }

    function createDeleteButton(stationName) {
        const button = makeActionButton(
            "del-btn",
            Icons.delete,
            `Удалить «${stationName}» из избранного`,
            "Удалить из избранного"
        );
        button.dataset.name = stationName;
        button.addEventListener("click", () => {
            removeFavorite(stationName);
            renderFavorites();
            // После перерисовки списка возвращаем фокус в поле поиска,
            // иначе он теряется на body вместе с удалённой кнопкой.
            runSearch({ focusInput: true });
        });
        return button;
    }

    function createResultItem(station, index, favorites) {
        const stationName = String(station.name || "Без названия").trim() || "Без названия";
        const stationUrl = String(station.url_resolved || station.url || "").trim();
        const stationLogo = typeof station.favicon === "string" ? station.favicon : "";
        const isFavorite = favorites.some((fav) => fav.name === stationName);

        const item = document.createElement("div");
        item.className = "search-result";

        if (index < STAGGER_LIMIT) {
            item.classList.add("stagger-item");
            item.style.animationDelay = `${index * 0.03}s`;
        }

        const img = document.createElement("img");
        img.alt = "";
        img.decoding = "async";
        if (index >= EAGER_IMAGE_LIMIT) {
            img.loading = "lazy";
        }
        let fallbackApplied = false;
        img.addEventListener("error", () => {
            if (fallbackApplied) {
                return;
            }
            fallbackApplied = true;
            img.src = FALLBACK_STATION_LOGO;
        });
        img.src = getSafeLogoUrl(stationLogo);

        const info = document.createElement("div");
        info.className = "info";

        const nameSpan = document.createElement("span");
        nameSpan.textContent = stationName;
        // Полное название доступно по наведению, даже если оно обрезано по строкам.
        nameSpan.title = stationName;

        const actions = document.createElement("div");
        actions.className = "actions";

        const playBtn = makeActionButton(
            "play-btn",
            Icons.playCircle,
            `Слушать «${stationName}»`,
            "Прослушать"
        );
        playBtn.dataset.url = stationUrl;
        playBtn.dataset.name = stationName;
        playBtn.dataset.logo = stationLogo;

        playBtn.addEventListener("click", async () => {
            if (playBtn.disabled) {
                return;
            }
            playBtn.disabled = true;
            let started = false;
            try {
                started = await startStationPlayback({
                    radioPlayer,
                    stationUrl,
                    stationName,
                    stationLogo,
                    radioLogo,
                    openMenu,
                    startEqualizer
                });
                if (started) {
                    closeSearch();
                }
            } catch (error) {
                console.error("Ошибка:", error);
                alert("Ошибка потока");
            } finally {
                playBtn.disabled = false;
                // После ошибки (или отмены) возвращаем фокус на кнопку, чтобы
                // можно было повторить попытку или выбрать другую станцию с клавиатуры.
                if (!started && isModalOpen() && playBtn.isConnected) {
                    playBtn.focus({ preventScroll: true });
                }
            }
        });

        const addBtn = makeActionButton(
            "add-btn",
            Icons.add,
            `Добавить «${stationName}» в избранное`,
            "Добавить в избранное"
        );
        addBtn.dataset.name = stationName;
        addBtn.dataset.url = stationUrl;
        addBtn.dataset.logo = stationLogo;

        addBtn.addEventListener("click", () => {
            addFavorite({
                name: stationName,
                url: stationUrl,
                logo: stationLogo
            });

            Haptics.success();
            renderFavorites();

            const delBtn = createDeleteButton(stationName);
            addBtn.replaceWith(delBtn);
            delBtn.focus({ preventScroll: true });
        });

        if (isFavorite) {
            actions.append(playBtn, createDeleteButton(stationName));
        } else {
            actions.append(playBtn, addBtn);
        }

        info.append(nameSpan, actions);
        item.append(img, info);

        return item;
    }

    async function runSearch({ focusInput = false } = {}) {
        const query = searchInput.value.trim();
        if (!query) {
            searchInput.focus();
            return;
        }

        const requestId = ++searchRequestId;
        setStatus("Поиск…");
        searchResults.setAttribute("aria-busy", "true");

        const url = `https://de1.api.radio-browser.info/json/stations/search?name=${encodeURIComponent(query)}`;

        try {
            const response = await fetch(url);
            if (!response.ok) {
                throw new Error(`Radio Browser HTTP ${response.status}`);
            }
            const data = await response.json();

            if (requestId !== searchRequestId) {
                return;
            }

            const stations = (Array.isArray(data) ? data : []).filter((station) =>
                station && String(station.url_resolved || station.url || "").trim()
            );

            if (stations.length === 0) {
                setStatus("Ничего не найдено");
                return;
            }

            const favorites = loadFavorites();
            const visibleStations = stations.slice(0, MAX_RESULTS);
            const fragment = document.createDocumentFragment();

            const count = document.createElement("p");
            count.className = "search-status search-status--count";
            count.textContent = stations.length > visibleStations.length
                ? `Найдено станций: ${stations.length} · показаны первые ${visibleStations.length}`
                : `Найдено станций: ${stations.length}`;
            fragment.appendChild(count);

            visibleStations.forEach((station, index) => {
                fragment.appendChild(createResultItem(station, index, favorites));
            });

            searchResults.replaceChildren(fragment);
            searchResults.scrollTop = 0;
            announce(count.textContent);

            Haptics.light();
        } catch (error) {
            if (requestId !== searchRequestId) {
                return;
            }
            console.error("Ошибка при поиске:", error);
            setStatus("Ошибка соединения с сервером радио", "error");
        } finally {
            if (requestId === searchRequestId) {
                searchResults.setAttribute("aria-busy", "false");
                if (focusInput) {
                    searchInput.focus({ preventScroll: true });
                }
            }
        }
    }

    searchStart.addEventListener("click", () => {
        runSearch();
    });

    resetDefault.addEventListener("click", () => {
        if (confirm("Сбросить список станций к стандартному?")) {
            resetFavorites();
        }
    });
}
