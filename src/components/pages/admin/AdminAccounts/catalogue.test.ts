import { expect, it } from "vitest";
import en from "../../../../../messages/en.json";
import ja from "../../../../../messages/ja.json";
import vi from "../../../../../messages/vi.json";

it.each([{ locale: "en", messages: en, range: "3\u201360" }, { locale: "vi", messages: vi, range: "3\u201360" }, { locale: "ja", messages: ja, range: "3\uff5e60" }])("E3-WEB-4: $locale customer credentials hint has a clean character range", ({ messages, range }) => {
  expect(messages.admin.accounts.modal.customerCredentialsInvalid).toContain(range);
});

it.each([{ locale: "en", messages: en }, { locale: "vi", messages: vi }, { locale: "ja", messages: ja }])("E3-CO-7: $locale has no unused checkout developer note", ({ messages }) => {
  expect(messages.admin.payments).not.toHaveProperty("serverBackedNote");
});
