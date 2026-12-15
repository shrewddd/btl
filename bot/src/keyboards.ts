import { Keyboard } from "grammy";
import type { Sponsor } from "./api";
import { languages, type Messages } from "./language";

export function menuKeyboard(m: Messages) {
  return Keyboard.from([[m.add, m.remove], [m.list], [m.settings, m.exit]]).resized();
}

export function languageKeyboard(m: Messages) {
  return Keyboard.from([...languages.map((language) => [language.languageName]), [m.back]]).resized();
}

export function confirmationKeyboard(m: Messages) {
  return new Keyboard().text(m.confirm).text(m.cancel).resized();
}

export function cancelKeyboard(m: Messages) {
  return new Keyboard().text(m.cancel).resized();
}

const pageSize = 10;

export function sponsorPage(sponsors: Sponsor[], page: number) {
  const offset = page * pageSize;
  return {
    entries: sponsors.slice(offset, offset + pageSize),
    hasPrevious: page > 0,
    hasNext: offset + pageSize < sponsors.length,
  };
}

export function sponsorKeyboard(m: Messages, page: ReturnType<typeof sponsorPage>) {
  const rows = page.entries.map((sponsor) => [`@${sponsor.handle}`]);
  const navigation = [];
  if (page.hasPrevious) navigation.push(m.previous);
  if (page.hasNext) navigation.push(m.next);
  if (navigation.length) rows.push(navigation);
  rows.push([m.back]);
  return Keyboard.from(rows).resized();
}
