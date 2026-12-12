import i18n from "../../../i18n";

const DAY = 24 * 60 * 60 * 1000;

function activeLocale() {
  const language = String(i18n.resolvedLanguage || i18n.language || "en").split("-")[0];
  return language === "fr" ? "fr-CA" : "en-CA";
}

/** "Today", "Yesterday", "3 days ago" or a short date. */
export function formatRelativeDate(value, t) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  const days = Math.floor((Date.now() - date.getTime()) / DAY);

  if (days <= 0) return t("Today");
  if (days === 1) return t("Yesterday");
  if (days < 7) return t("{{count}} days ago", { count: days });

  return formatDate(value);
}

export function formatDate(value, options = { day: "numeric", month: "short", year: "numeric" }) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(activeLocale(), options);
}
