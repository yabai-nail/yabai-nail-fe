import { describe, expect, it } from "vitest";
import { changedSalonSettings, rebaseSalonDraft } from "./BranchSettingsForm";

const SAVED = {
  openingHours: { openTime: "10:00", closeTime: "18:00", lastBookingTime: "17:00" },
  amenities: ["WIFI"],
  paymentMethods: ["CASH"],
} as const;

describe("salon settings patch", () => {
  it("does not send opening hours when only an amenity changed", () => {
    expect(changedSalonSettings({ ...SAVED, amenities: [] }, SAVED)).toEqual({ amenities: [] });
  });

  it("sends the last booking time alone, never the branch's own hours", () => {
    const draft = { ...SAVED, openingHours: { ...SAVED.openingHours, lastBookingTime: "16:30" } };
    expect(changedSalonSettings(draft, SAVED)).toEqual({ openingHours: { lastBookingTime: "16:30" } });
  });

  it("follows new branch hours without losing an unsaved amenity", () => {
    const after = { ...SAVED, openingHours: { openTime: "10:00", closeTime: "20:00", lastBookingTime: "19:00" } };
    const draft = rebaseSalonDraft({ ...SAVED, amenities: [] }, SAVED, after);
    expect(draft).toEqual({ ...after, amenities: [] });
    expect(changedSalonSettings(draft, after)).toEqual({ amenities: [] });
  });
});
