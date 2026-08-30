import { describe, expect, it } from "vitest";
import { loadProfile } from "./loadProfile";

// Guards the data-access boundary itself: whatever profile.json contains,
// loadProfile() must hand back an object shaped like Profile so every
// consumer (App today, Iteration 2's CV parser later) can rely on it
// without re-validating the shape itself.
describe("loadProfile", () => {
  it("returns an object with the required top-level profile sections", () => {
    const profile = loadProfile();

    expect(profile.basics).toBeDefined();
    expect(typeof profile.basics.name).toBe("string");
    expect(typeof profile.basics.title).toBe("string");
    expect(typeof profile.summary).toBe("string");
    expect(Array.isArray(profile.skills)).toBe(true);
    expect(Array.isArray(profile.experience)).toBe(true);
    expect(Array.isArray(profile.projects)).toBe(true);
    expect(Array.isArray(profile.education)).toBe(true);
    expect(Array.isArray(profile.certifications)).toBe(true);
  });

  it("returns the same data on repeated calls", () => {
    expect(loadProfile()).toEqual(loadProfile());
  });
});
