// Карта відповідності кодів мов та прапорців-емодзі
export const FLAG_MAP = {
    en: "🇬🇧",
    uk: "🇺🇦",
    de: "🇩🇪",
    fr: "🇫🇷",
    es: "🇪🇸",
    it: "🇮🇹",
    pl: "🇵🇱",
};

// Набір усіх прапорців — для швидкої перевірки "чи це вже прапорець"
export const FLAG_SET = new Set(Object.values(FLAG_MAP));
