import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ProfileSummary } from "./ProfileSummary";

describe("ProfileSummary", () => {
  it("renders the given summary text", () => {
    render(<ProfileSummary summary="Builds reliable, well-tested software." />);
    expect(
      screen.getByText("Builds reliable, well-tested software.")
    ).toBeInTheDocument();
  });

  it("renders an empty paragraph rather than crashing on an empty summary", () => {
    const { container } = render(<ProfileSummary summary="" />);
    const paragraph = container.querySelector("p");
    expect(paragraph).not.toBeNull();
    expect(paragraph?.textContent).toBe("");
  });
});
