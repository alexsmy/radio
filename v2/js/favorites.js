const storageKey = "radioFavorites";

// Версия ассетов. На сервере подставляется build-id (меняется при обновлении файлов),
// при открытии файла напрямую — текущая дата. Номер версии вручную менять не нужно.
const BUILD_VERSION =
    (typeof window !== "undefined" && window.__RADIO_BUILD__) ||
    new Date().toISOString().slice(0, 10).replace(/-/g, "");

const AIRPORT_LOGO = `img/airport-lounge-v2.jpg?v=${BUILD_VERSION}`;

// Локальная заглушка вместо внешнего via.placeholder.com (не грузит сеть и не ломается).
export const FALLBACK_STATION_LOGO = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0' stop-color='%232a3a86'/%3E%3Cstop offset='1' stop-color='%23131a44'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='64' height='64' rx='16' fill='url(%23g)'/%3E%3Cpath d='M25 43V21l19-3v22' fill='none' stroke='%23bfefff' stroke-width='3.2' stroke-linecap='round' stroke-linejoin='round'/%3E%3Ccircle cx='21' cy='43' r='4.5' fill='%23bfefff'/%3E%3Ccircle cx='40' cy='40' r='4.5' fill='%23bfefff'/%3E%3C/svg%3E";

const defaultStations = [
    { name: "Шоколад 🍫", url: "https://choco.hostingradio.ru:10010/fm", logo: "https://radiopotok.ru/f/station_webp/256/780.webp" },
    { name: "Релакс FM 🤗", url: "http://pub0101.101.ru:8000/stream/reg/mp3/128/region_relax_73", logo: "https://radiopotok.ru/f/station_webp/256/597.webp" },
    { name: "Монте Карло 🎶", url: "http://montecarlo.hostingradio.ru/montecarlo128.mp3", logo: "https://radiopotok.ru/f/station_webp/256/603.webp" },
    { name: "ALEX 💗Best Lounge Music", url: "https://listen7.myradio24.com/avmarushak", logo: "https://top-radio.ru/assets/image/radio/180/radio-alex-best-lounge-music.jpg" },
    { name: "AIRPORT✈️ LOUNGE RADIO", url: "https://az1.mediacp.eu/listen/airport-lounge-radio/radio.mp3", logo: "img/airport-lounge-v2.jpg" }
];

// Локальный логотип AIRPORT — только для самой станции AIRPORT Lounge Radio,
// а не для любой станции со словом «airport» в названии.
export function isAirportStation(station) {
    if (!station) return false;
    const name = String(station.name || "").toLowerCase();
    const url = String(station.url || "");
    const matchesName = name.includes("airport") && name.includes("lounge") && name.includes("radio");
    return matchesName || /airport-lounge-radio/i.test(url);
}

// Логотип Airport всегда отдаём локальный и с актуальной версией,
// даже если в localStorage остался старый внешний URL.
export function resolveStationLogo(station) {
    if (isAirportStation(station)) {
        return AIRPORT_LOGO;
    }
    const logo = typeof station?.logo === "string" ? station.logo.trim() : "";
    if (!logo) {
        return FALLBACK_STATION_LOGO;
    }
    // Только безопасные источники картинки: локальный путь, http(s), data:image.
    const safe = /^(https?:\/\/|data:image\/|img\/)/i.test(logo) || logo.startsWith("//");
    return safe ? logo : FALLBACK_STATION_LOGO;
}

export function loadFavorites() {
    let stored = null;
    try {
        stored = JSON.parse(localStorage.getItem(storageKey));
    } catch (error) {
        stored = null;
    }

    if (!Array.isArray(stored)) {
        localStorage.setItem(storageKey, JSON.stringify(defaultStations));
        return [...defaultStations];
    }

    // Миграция: чиним логотип Airport в уже сохранённом списке.
    let changed = false;
    const migrated = stored.map((station) => {
        if (isAirportStation(station) && station.logo !== "img/airport-lounge-v2.jpg") {
            changed = true;
            return { ...station, logo: "img/airport-lounge-v2.jpg" };
        }
        return station;
    });

    if (changed) {
        localStorage.setItem(storageKey, JSON.stringify(migrated));
    }

    return migrated;
}

export function saveFavorites(favorites) {
    localStorage.setItem(storageKey, JSON.stringify(favorites));
}

export function renderFavorites(radioMenu) {
    const favorites = loadFavorites();
    radioMenu.innerHTML = "";

    if (favorites.length === 0) {
        radioMenu.innerHTML = `
            <div class="empty-favorites stagger-item">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"></path>
                    <line x1="12" y1="11" x2="12" y2="17"></line>
                    <line x1="9" y1="14" x2="15" y2="14"></line>
                </svg>
                <span>Список избранного пуст</span>
                <span class="empty-favorites__hint">Добавьте станции через поиск</span>
            </div>
        `;
        return;
    }

    favorites.forEach((station, index) => {
        const button = document.createElement("button");
        button.type = "button";
        button.value = station.url;
        button.classList.add("radio-menu-item");
        button.classList.add("stagger-item");
        button.style.animationDelay = `${Math.min(index, 12) * 0.05}s`;

        button.title = station.name;

        const img = document.createElement("img");
        img.alt = "";
        img.decoding = "async";
        let fallbackApplied = false;
        img.addEventListener("error", () => {
            if (fallbackApplied) return;
            fallbackApplied = true;
            img.dataset.fallback = "true";
            img.src = FALLBACK_STATION_LOGO;
        });
        img.src = resolveStationLogo(station);
        // Без lazy: список маленький, а на мобильных ленивые картинки
        // внутри скрытого меню иногда не подгружаются.

        const label = document.createElement("span");
        label.textContent = station.name;

        button.append(img, label);
        radioMenu.appendChild(button);
    });
}

export function resetFavorites(radioMenu) {
    localStorage.removeItem(storageKey);
    loadFavorites();
    renderFavorites(radioMenu);
}

export function addFavorite({ name, url, logo }) {
    const favorites = loadFavorites();
    if (!favorites.some(f => f.name === name)) {
        favorites.push({ name, url, logo });
        saveFavorites(favorites);
    }
}

export function removeFavorite(name) {
    const favorites = loadFavorites();
    const updatedFavorites = favorites.filter(station => station.name !== name);
    saveFavorites(updatedFavorites);
}
