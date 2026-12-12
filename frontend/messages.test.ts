import { expect, test } from "bun:test";
import english from "./messages/en.json";
import { locales } from "./project.inlang/settings.json";

for (const locale of locales) {
  test(`${locale} has all message keys and no empty translations`, async () => {
    const messages = await Bun.file(new URL(`./messages/${locale}.json`, import.meta.url)).json();
    expect(Object.keys(messages).sort()).toEqual(Object.keys(english).sort());
    for (const translation of Object.values(messages)) {
      expect(translation).toMatch(/\S/);
    }
  });
}
