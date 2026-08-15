import * as Main from "resource:///org/gnome/shell/ui/main.js";
import { Extension } from "resource:///org/gnome/shell/extensions/extension.js";
import GLib from "gi://GLib";
import { LifecycleManager } from "./src/lifecycleManager.js";

export default class FlagIndicatorExtension extends Extension {
    enable() {
        this._indicator = Main.panel.statusArea.keyboard;

        if (this._indicator) {
            this._startLifecycle();
        } else {
            // Індикатор клавіатури ще не готовий — чекаємо його появи
            this._timeout = GLib.timeout_add_seconds(
                GLib.PRIORITY_DEFAULT,
                1,
                () => {
                    this._indicator = Main.panel.statusArea.keyboard;
                    if (this._indicator) {
                        this._startLifecycle();
                        return GLib.SOURCE_REMOVE;
                    }
                    return GLib.SOURCE_CONTINUE;
                },
            );
        }
    }

    _startLifecycle() {
        this._settings = this.getSettings();
        this._lifecycleManager = new LifecycleManager(
            this._indicator,
            this._settings,
        );
        this._lifecycleManager.enable();
    }

    disable() {
        if (this._timeout) {
            GLib.source_remove(this._timeout);
            this._timeout = null;
        }

        if (this._lifecycleManager) {
            this._lifecycleManager.disable();
            this._lifecycleManager = null;
        }

        this._settings = null;
        this._indicator = null;
    }
}
