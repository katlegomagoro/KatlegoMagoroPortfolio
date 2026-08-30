import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ProfileHeader } from "./ProfileHeader";

// Unit-level, unlike App.test.tsx: fixed props instead of real profile.json,
// so this keeps passing regardless of what's in the data file.
describe("ProfileHeader", () => {
  it("renders the given name as the page heading", () => {
    render(<ProfileHeader name="Jane Doe" title="Software Engineer" />);
    expect(
      screen.getByRole("heading", { name: "Jane Doe" })
    ).toBeInTheDocument();
  });

  it("renders the given title", () => {
    render(<ProfileHeader name="Jane Doe" title="Software Engineer" />);
    expect(screen.getByText("Software Engineer")).toBeInTheDocument();
  });
});
