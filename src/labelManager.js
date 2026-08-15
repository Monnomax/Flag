import St from "gi://St";
import GLib from "gi://GLib";
import { FLAG_MAP, FLAG_SET } from "./flagMap.js";

/**
 * Клас відповідає за рекурсивний пошук об'єктів St.Label усередині контейнера,
 * заміну тексту розкладки на прапорець та застосування стилів (розмір, відступи)
 * відповідно до налаштувань розширення.
 */
export class LabelManager {
    constructor(settings) {
        this._settings = settings;
        this._signals = [];
        this._pendingUpdates = new Map();
        this._disabled = false;
    }

    _findLabels(actor) {
        const labels = [];
        if (actor instanceof St.Label) labels.push(actor);
        if (actor.get_children) {
            for (const child of actor.get_children()) {
                labels.push(...this._findLabels(child));
            }
        }
        return labels;
    }

    setupLabels(container, className) {
        if (this._disabled || !container) return;

        const labels = this._findLabels(container);

        for (const label of labels) {
            if (label._flagIndicatorConnected) {
                this._updateLabel(label);
                continue;
            }

            label._flagType = className;

            if (FLAG_SET.has(label.text)) continue;

            label._originalText = label.text;

            label.add_style_class_name("keyboard-flag-common");
            label.add_style_class_name(className);

            const signalId = label.connect("notify::text", () => {
                try {
                    if (
                        this._disabled ||
                        label._flagIndicatorConnected !== true
                    )
                        return;
                    if (!FLAG_SET.has(label.text)) {
                        label._originalText = label.text;

                        // Відкладаємо оновлення тексту в кінець черги подій,
                        // щоб уникнути конфліктів та блокувань від GObject.
                        this._scheduleLabelUpdate(label);
                    }
                } catch (e) {
                    if (!this._isDisposedError(e)) {
                        console.warn(
                            `Failed to process flag label text update: ${e}`,
                        );
                    }
                }
            });

            this._signals.push({ obj: label, id: signalId });
            label._flagIndicatorConnected = true;

            this._updateLabel(label);
        }
    }

    _scheduleLabelUpdate(label) {
        if (this._disabled || !label || !this._settings) return;

        this._cancelPendingLabelUpdate(label);

        const sourceId = GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
            this._pendingUpdates.delete(label);

            if (!label || !this._settings) return GLib.SOURCE_REMOVE;

            try {
                if (!this._disabled && label._flagIndicatorConnected === true) {
                    this._updateLabel(label);
                }
            } catch (e) {
                if (!this._isDisposedError(e)) {
                    console.warn(`Failed to update flag label: ${e}`);
                }
            }

            return GLib.SOURCE_REMOVE;
        });

        this._pendingUpdates.set(label, sourceId);
    }

    _cancelPendingLabelUpdate(label) {
        if (!label) return;

        const sourceId = this._pendingUpdates.get(label);
        if (sourceId !== undefined) {
            try {
                GLib.source_remove(sourceId);
            } catch (e) {
                if (!this._isDisposedError(e)) {
                    console.warn(
                        `Failed to cancel pending flag label update: ${e}`,
                    );
                }
            }
            this._pendingUpdates.delete(label);
        }
    }

    _isDisposedError(error) {
        if (!error) return false;

        const message =
            error.message ?? error.toString?.() ?? String(error ?? "");

        return (
            typeof message === "string" &&
            (message.includes("already disposed") ||
                message.includes("disposed") ||
                message.includes("has been destroyed"))
        );
    }

    _updateLabel(label) {
        if (this._disabled || !label || !this._settings) return;

        try {
            const textToProcess = label._originalText || label.text;
            const rawText = textToProcess
                .replace(/[()]/g, "")
                .toLowerCase()
                .trim();
            const code = rawText.split(" ").pop();

            if (FLAG_MAP[code]) {
                this._applyFlagSize(label);
                label.set_text(FLAG_MAP[code]);
            }
        } catch (e) {
            if (!this._isDisposedError(e)) {
                console.warn(`Failed to update flag label text: ${e}`);
            }
        }
    }

    _applyFlagSize(label) {
        if (this._disabled || !label || !this._settings) return;

        const settingKey =
            label._flagType === "flag-panel" ? "panel-size" : "menu-size";
        const settingValue = this._settings.get_int(settingKey);
        const marginLeftKey =
            label._flagType === "flag-panel"
                ? "panel-margin-left"
                : "menu-margin-left";
        const marginRightKey =
            label._flagType === "flag-panel"
                ? "panel-margin-right"
                : "menu-margin-right";

        const marginLeft = this._settings.get_int(marginLeftKey);
        const marginRight = this._settings.get_int(marginRightKey);
        label.style = `font-size: ${settingValue}pt; margin-left: ${marginLeft}px; margin-right: ${marginRight}px;`;
    }

    refreshAllLabels() {
        if (this._disabled) return;

        for (let s of this._signals) {
            if (s.obj) this._updateLabel(s.obj);
        }
    }

    disable() {
        this._disabled = true;

        for (const s of this._signals) {
            const label = s.obj;
            if (!label) continue;

            try {
                this._cancelPendingLabelUpdate(label);
                label.disconnect?.(s.id);
            } catch (e) {
                if (!this._isDisposedError(e)) {
                    console.error(e);
                }
            }

            try {
                if (label._originalText) {
                    label.set_text(label._originalText);
                }

                label.set_style("");
                label.remove_style_class_name("keyboard-flag-common");
                label.remove_style_class_name("flag-panel");
                label.remove_style_class_name("flag-menu");

                delete label._flagIndicatorConnected;
                delete label._originalText;
                delete label._flagType;
            } catch (e) {
                if (!this._isDisposedError(e)) {
                    console.error(e);
                }
            }
        }

        this._signals = [];
        this._pendingUpdates.clear();
        this._settings = null;
    }
}
