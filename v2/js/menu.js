import { startStationPlayback } from "./playback.js?v=20261231";

export function initMenu({
    openMenu,
    radioMenu,
    radioPlayer,
    body,
    radioLogo,
    setRandomTheme,
    startEqualizer,
    renderFavorites
}) {
    let lastFocused = null;

    function isMenuOpen() {
        return radioMenu.classList.contains("show");
    }

    function getFocusableItems() {
        return [...radioMenu.querySelectorAll('button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])')]
            .filter((el) => el.getClientRects().length > 0);
    }

    function setMenuOpen(open, { restoreFocus = true } = {}) {
        if (open === isMenuOpen()) {
            return;
        }

        if (open) {
            lastFocused = document.activeElement instanceof HTMLElement
                ? document.activeElement
                : openMenu;

            renderFavorites();

            radioMenu.classList.add("show");
            radioMenu.setAttribute("aria-hidden", "false");
            body.classList.add("menu-open");
            openMenu.setAttribute("aria-expanded", "true");

            const firstItem = getFocusableItems()[0];
            (firstItem || radioMenu).focus({ preventScroll: true });
            return;
        }

        radioMenu.classList.remove("show");
        radioMenu.setAttribute("aria-hidden", "true");
        body.classList.remove("menu-open");
        openMenu.setAttribute("aria-expanded", "false");

        if (restoreFocus) {
            const target = lastFocused && document.contains(lastFocused)
                ? lastFocused
                : openMenu;
            target.focus({ preventScroll: true });
        }
    }

    openMenu.addEventListener("click", (e) => {
        e.stopPropagation();
        setMenuOpen(!isMenuOpen());
    });

    // Клик по затемнению (.scrim) или мимо меню закрывает его.
    document.addEventListener("click", (e) => {
        if (!isMenuOpen()) {
            return;
        }
        if (!radioMenu.contains(e.target) && !openMenu.contains(e.target)) {
            setMenuOpen(false);
        }
    });

    document.addEventListener("keydown", (event) => {
        if (!isMenuOpen()) {
            return;
        }

        if (event.key === "Escape") {
            event.preventDefault();
            setMenuOpen(false);
            return;
        }

        if (event.key !== "Tab") {
            return;
        }

        const focusable = getFocusableItems();
        if (focusable.length === 0) {
            event.preventDefault();
            radioMenu.focus({ preventScroll: true });
            return;
        }

        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        const active = document.activeElement;

        if (event.shiftKey) {
            if (active === first || active === radioMenu || !radioMenu.contains(active)) {
                event.preventDefault();
                last.focus();
            }
        } else if (active === last || !radioMenu.contains(active)) {
            event.preventDefault();
            first.focus();
        }
    });

    radioMenu.addEventListener("click", async (event) => {
        const button = event.target.closest("button.radio-menu-item");
        if (!button || !radioMenu.contains(button)) {
            return;
        }

        const selectedStationUrl = button.value;
        if (!selectedStationUrl) {
            return;
        }

        const stationName = button.querySelector("span")?.textContent || "";
        const logoImg = button.querySelector("img");
        // Если логотип в меню не загрузился, в hero показываем заглушку-плейсхолдер,
        // а не data-URI картинку из меню.
        const selectedStationLogo = logoImg && logoImg.dataset.fallback !== "true"
            ? logoImg.getAttribute("src") || ""
            : "";

        // Закрываем меню сразу по клику, не дожидаясь загрузки потока.
        // Иначе на медленной сети / мобильном Safari меню висит до ответа play().
        setMenuOpen(false);

        try {
            await startStationPlayback({
                radioPlayer,
                stationUrl: selectedStationUrl,
                stationName,
                stationLogo: selectedStationLogo,
                radioLogo,
                openMenu,
                setRandomTheme,
                startEqualizer
            });
        } catch (error) {
            alert("Не удалось запустить поток станции.");
        }
    });
}
