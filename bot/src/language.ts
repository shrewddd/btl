import en from "../messages/en.json";
import ru from "../messages/ru.json";
import uk from "../messages/uk.json";

export const languages = [en, uk, ru];
export type Messages = typeof en;

export function defaultLanguage(code?: string): Messages {
  switch (code?.split("-")[0]?.toLowerCase()) {
    case "uk":
      return uk;
    case "ru":
      return ru;
    default:
      return en;
  }
}
