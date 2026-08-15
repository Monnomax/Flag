import GLib from "gi://GLib";
import { InputSourceSwitcher } from "./inputSourceSwitcher.js";
import { LabelManager } from "./labelManager.js";
import { getInputSourceManager } from "resource:///org/gnome/shell/ui/status/keyboard.js";

/**
 * Клас керує життєвим циклом активної частини розширення: підключенням
 * сигналів налаштувань і меню, оновленням через події зміни розкладки,
 * та коректним завершенням роботи.
 */
export class LifecycleManager {
    constructor(indicator, settings) {
        this._indicator = indicator;
        this._settings = settings;

        this._labelManager = new LabelManager(settings);
        this._inputSwitcher = new InputSourceSwitcher(indicator);

        this._settingsSignal = null;
        this._menuSignal = null;
        this._sourceChangedSignal = null;
    }

    enable() {
        this._settingsSignal = this._settings.connect("changed", () =>
            this._labelManager.refreshAllLabels(),
        );

        this._inputSwitcher.enable();

        // Підключаємо меню один раз для обробки прапорців у випадаючому списку
        if (this._indicator?.menu) {
            this._menuSignal = this._indicator.menu.connect(
                "open-state-changed",
                (menu, isOpen) => {
                    if (isOpen)
                        this._labelManager.setupLabels(menu.box, "flag-menu");
                },
            );
        }

        // Одноразово скануємо панель при увімкненні розширення
        this._labelManager.setupLabels(this._indicator, "flag-panel");

        // Підключаємося до події зміни розкладки
        const sourceManager = getInputSourceManager();
        if (sourceManager) {
            this._sourceChangedSignal = sourceManager.connect(
                "current-source-changed",
                () => {
                    if (this._indicator) {
                        // Використовуємо GLib.idle_add, щоб дати GNOME Shell 
                        // повністю завершити оновлення UI перед нашим втручанням
                        GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
                            this._labelManager.setupLabels(this._indicator, "flag-panel");
                            return GLib.SOURCE_REMOVE;
                        });
                    }
                }
            );
        }
    }

    disable() {
        if (this._sourceChangedSignal) {
            const manager = getInputSourceManager();
            if (manager) {
                manager.disconnect(this._sourceChangedSignal);
            }
            this._sourceChangedSignal = null;
        }

        if (this._settingsSignal) {
            this._settings.disconnect(this._settingsSignal);
            this._settingsSignal = null;
        }

        if (this._menuSignal && this._indicator?.menu) {
            this._indicator.menu.disconnect(this._menuSignal);
            this._menuSignal = null;
        }

        this._inputSwitcher.disable();
        this._labelManager.disable();

        this._indicator = null;
    }
}