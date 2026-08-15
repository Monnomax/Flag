import Clutter from "gi://Clutter";
import GLib from "gi://GLib";
import { getInputSourceManager } from "resource:///org/gnome/shell/ui/status/keyboard.js";

/**
 * Клас відповідає за перехоплення лівого кліку на індикаторі клавіатури
 * та перемикання на наступну розкладку без відкриття випадаючого меню.
 */
export class InputSourceSwitcher {
    constructor(indicator) {
        this._indicator = indicator;
        this._clickSignalId = null;
    }

    enable() {
        if (!this._indicator) return;

        // Використовуємо 'captured-event', щоб перехопити подію ДО того, як її оброблять
        // внутрішні ClickAction або MenuManager самого GNOME Shell.
        this._clickSignalId = this._indicator.connect(
            "captured-event",
            (actor, event) => {
                const type = event.type();

                if (
                    type === Clutter.EventType.BUTTON_PRESS ||
                    type === Clutter.EventType.BUTTON_RELEASE
                ) {
                    const button = event.get_button();

                    // Перехоплюємо виключно лівий клік
                    if (button === Clutter.BUTTON_PRIMARY) {
                        if (type === Clutter.EventType.BUTTON_PRESS) {
                            this._switchInputSource();
                        }
                        // Повністю зупиняємо поширення обох подій (press & release), щоб меню не відкривалося
                        return Clutter.EVENT_STOP;
                    }
                }
                return Clutter.EVENT_PROPAGATE;
            },
        );
    }

    _switchInputSource() {
        try {
            const manager = getInputSourceManager();
            if (!manager) return;

            const current = manager._currentSource;
            const mruSources = manager._mruSources;

            if (!current || !mruSources || mruSources.length <= 1) return;

            // Шукаємо індекс поточної розкладки та вираховуємо наступну
            let currentIndex = mruSources.indexOf(current);
            let nextIndex = (currentIndex + 1) % mruSources.length;
            let nextSource = mruSources[nextIndex];

            // Відкладаємо активацію розкладки до наступного циклу подій,
            // щоб не блокувати головний потік Mutter (композитора Wayland)
            if (nextSource && typeof nextSource.activate === "function") {
                GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
                    nextSource.activate();
                    return GLib.SOURCE_REMOVE;
                });
            }
        } catch (error) {
            console.error(
                "FlagIndicatorExtension: Помилка зміни розкладки:",
                error,
            );
        }
    }

    disable() {
        if (this._clickSignalId && this._indicator) {
            this._indicator.disconnect(this._clickSignalId);
            this._clickSignalId = null;
        }
        this._indicator = null;
    }
}
