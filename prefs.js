import { ExtensionPreferences } from "resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js";
import Adw from "gi://Adw";
import Gtk from "gi://Gtk";
import Gio from "gi://Gio";
import GLib from "gi://GLib";

export default class FlagIndicatorPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        const page = new Adw.PreferencesPage();

        window.add(page);

        // Група 1: На панелі
        const panelMarginGroup = new Adw.PreferencesGroup({
            title: "На панелі",
        });
        page.add(panelMarginGroup);

        this._addButtonSliderRow(
            panelMarginGroup,
            settings,
            "panel-size",
            "Розмір",
            8,
            30,
        );

        this._addButtonSliderRow(
            panelMarginGroup,
            settings,
            "panel-margin-left",
            "Лівий відступ",
            0,
            50,
        );

        this._addButtonSliderRow(
            panelMarginGroup,
            settings,
            "panel-margin-right",
            "Правий відступ",
            0,
            50,
        );

        // Група 2: В меню
        const menuMarginGroup = new Adw.PreferencesGroup({
            title: "В меню",
        });
        page.add(menuMarginGroup);

        this._addButtonSliderRow(
            menuMarginGroup,
            settings,
            "menu-size",
            "Розмір",
            8,
            30,
        );

        this._addButtonSliderRow(
            menuMarginGroup,
            settings,
            "menu-margin-left",
            "Лівий відступ",
            0,
            50,
        );

        this._addButtonSliderRow(
            menuMarginGroup,
            settings,
            "menu-margin-right",
            "Правий відступ",
            0,
            50,
        );

        // Група 3: Налаштування
        const settingsActionsGroup = new Adw.PreferencesGroup({
            title: "Налаштування",
        });
        page.add(settingsActionsGroup);

        this._addSettingsActionsRow(settingsActionsGroup, settings, window);
    }

    _addSettingsActionsRow(container, settings, window) {
        const row = new Adw.ActionRow({ title: "Дії з налаштуваннями" });

        const buttonBox = new Gtk.Box({
            orientation: Gtk.Orientation.HORIZONTAL,
            spacing: 6,
            valign: Gtk.Align.CENTER,
            homogeneous: true,
        });

        const importButton = new Gtk.Button({ label: "Імпорт" });
        const exportButton = new Gtk.Button({ label: "Експорт" });
        const resetButton = new Gtk.Button({ label: "Скинути" });
        resetButton.add_css_class("destructive-action");

        importButton.connect("clicked", () => {
            this._importSettings(settings, window);
        });

        exportButton.connect("clicked", () => {
            this._exportSettings(settings, window);
        });

        resetButton.connect("clicked", () => {
            this._resetSettings(settings, window);
        });

        buttonBox.append(importButton);
        buttonBox.append(exportButton);
        buttonBox.append(resetButton);

        row.add_suffix(buttonBox);
        container.add(row);

        return row;
    }

    _getJsonFileFilter() {
        const filter = new Gtk.FileFilter();
        filter.set_name("JSON (*.json)");
        filter.add_pattern("*.json");
        filter.add_mime_type("application/json");
        return filter;
    }

    _showErrorDialog(window, heading, body) {
        const dialog = new Adw.AlertDialog({
            heading,
            body,
        });
        dialog.add_response("ok", "Гаразд");
        dialog.present(window);
    }

    _exportSettings(settings, window) {
        const schema = settings.settings_schema;
        const keys = schema.list_keys();
        const data = {};

        for (const key of keys) {
            data[key] = settings.get_value(key).deep_unpack();
        }

        const dialog = new Gtk.FileDialog({
            title: "Експорт налаштувань",
            initial_name: "flag-indicator-settings.json",
        });

        const filterList = new Gio.ListStore({ item_type: Gtk.FileFilter });
        filterList.append(this._getJsonFileFilter());
        dialog.set_filters(filterList);

        dialog.save(window, null, (_dialog, result) => {
            try {
                const file = dialog.save_finish(result);
                const contents = JSON.stringify(data, null, 2);
                file.replace_contents(
                    contents,
                    null,
                    false,
                    Gio.FileCreateFlags.REPLACE_DESTINATION,
                    null,
                );
            } catch (e) {
                if (!e.matches?.(Gtk.DialogError, Gtk.DialogError.DISMISSED)) {
                    this._showErrorDialog(
                        window,
                        "Помилка експорту",
                        e.message,
                    );
                }
            }
        });
    }

    _importSettings(settings, window) {
        const dialog = new Gtk.FileDialog({
            title: "Імпорт налаштувань",
        });

        const filterList = new Gio.ListStore({ item_type: Gtk.FileFilter });
        filterList.append(this._getJsonFileFilter());
        dialog.set_filters(filterList);

        dialog.open(window, null, (_dialog, result) => {
            try {
                const file = dialog.open_finish(result);
                const [ok, contents] = file.load_contents(null);

                if (!ok) {
                    throw new Error("Не вдалося прочитати файл");
                }

                const text = new TextDecoder("utf-8").decode(contents);
                const data = JSON.parse(text);
                const schema = settings.settings_schema;

                for (const key of Object.keys(data)) {
                    if (!schema.has_key(key)) {
                        continue;
                    }

                    const schemaKey = schema.get_key(key);
                    const type = schemaKey.get_value_type();
                    const variant = new GLib.Variant(
                        type.dup_string(),
                        data[key],
                    );

                    if (schemaKey.range_check(variant)) {
                        settings.set_value(key, variant);
                    }
                }
            } catch (e) {
                if (!e.matches?.(Gtk.DialogError, Gtk.DialogError.DISMISSED)) {
                    this._showErrorDialog(
                        window,
                        "Помилка імпорту",
                        e.message,
                    );
                }
            }
        });
    }

    _resetSettings(settings, window) {
        const dialog = new Adw.AlertDialog({
            heading: "Скинути налаштування?",
            body: "Усі налаштування розширення буде повернено до значень за замовчуванням.",
        });

        dialog.add_response("cancel", "Скасувати");
        dialog.add_response("reset", "Скинути");
        dialog.set_response_appearance(
            "reset",
            Adw.ResponseAppearance.DESTRUCTIVE,
        );

        dialog.connect("response", (_d, response) => {
            if (response !== "reset") {
                return;
            }

            const schema = settings.settings_schema;
            const keys = schema.list_keys();

            for (const key of keys) {
                settings.reset(key);
            }
        });

        dialog.present(window);
    }

    _addButtonSliderRow(container, settings, key, title, min, max) {
        const row = new Adw.ActionRow({ title });

        const button = new Gtk.Button({
            label: settings.get_int(key).toString(),
            valign: Gtk.Align.CENTER,
        });

        button.set_size_request(72, -1);

        const clampValue = (value) =>
            Math.max(min, Math.min(max, Math.round(value)));

        const setConfigValue = (value) => {
            settings.set_int(key, clampValue(value));
        };

        const scrollCtrl = new Gtk.EventControllerScroll({
            flags:
                Gtk.EventControllerScrollFlags.VERTICAL |
                Gtk.EventControllerScrollFlags.HORIZONTAL,
        });

        scrollCtrl.connect("scroll", (_ctrl, dx, dy) => {
            const current = settings.get_int(key);
            if (dy < 0 || dx < 0) {
                setConfigValue(current + 1);
            } else if (dy > 0 || dx > 0) {
                setConfigValue(current - 1);
            }
            return true;
        });

        button.add_controller(scrollCtrl);

        settings.connect(`changed::${key}`, () => {
            button.label = settings.get_int(key).toString();
        });

        row.add_suffix(button);
        container.add(row);

        return row;
    }
}
