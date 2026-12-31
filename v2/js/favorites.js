const storageKey = "radioFavorites";

// Версия ассетов. На сервере подставляется build-id (меняется при обновлении файлов),
// при открытии файла напрямую — текущая дата. Номер версии вручную менять не нужно.
const BUILD_VERSION =
    (typeof window !== "undefined" && window.__RADIO_BUILD__) ||
    new Date().toISOString().slice(0, 10).replace(/-/g, "");

const AIRPORT_LOGO = `img/airport-lounge-v2.jpg?v=${BUILD_VERSION}`;

const defaultStations = [
    { name: "Шоколад 🍫", url: "https://choco.hostingradio.ru:10010/fm", logo: "https://radiopotok.ru/f/station_webp/256/780.webp" },
    { name: "Релакс FM 🤗", url: "http://pub0101.101.ru:8000/stream/reg/mp3/128/region_relax_73", logo: "https://radiopotok.ru/f/station_webp/256/597.webp" },
    { name: "Монте Карло 🎶", url: "http://montecarlo.hostingradio.ru/montecarlo128.mp3", logo: "https://radiopotok.ru/f/station_webp/256/603.webp" },
    { name: "ALEX 💗Best Lounge Music", url: "https://listen7.myradio24.com/avmarushak", logo: "https://top-radio.ru/assets/image/radio/180/radio-alex-best-lounge-music.jpg" },
    { name: "AIRPORT✈️ LOUNGE RADIO", url: "https://az1.mediacp.eu/listen/airport-lounge-radio/radio.mp3", logo: "img/airport-lounge-v2.jpg" }
];

function isAirportStation(station) {
    if (!station) return false;
    const name = String(station.name || "");
    const url = String(station.url || "");
    return /airport/i.test(name) || /airport-lounge-radio/i.test(url);
}

// Логотип Airport всегда отдаём локальный и с актуальной версией,
// даже если в localStorage остался старый внешний URL.
function resolveLogo(station) {
    if (isAirportStation(station)) {
        return AIRPORT_LOGO;
    }
    return station.logo;
}

export function loadFavorites() {
    const stored = JSON.parse(localStorage.getItem(storageKey));
    if (stored === null) {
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
                <span style="font-size: 0.8em; opacity: 0.7;">Добавьте станции через поиск</span>
            </div>
        `;
        return;
    }

    favorites.forEach((station, index) => {
        const button = document.createElement("button");
        button.value = station.url;
        button.classList.add("radio-menu-item");
        button.classList.add("stagger-item");
        button.style.animationDelay = `${index * 0.05}s`;

        button.title = station.name;

        const img = document.createElement("img");
        img.src = resolveLogo(station);
        img.alt = station.name;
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
