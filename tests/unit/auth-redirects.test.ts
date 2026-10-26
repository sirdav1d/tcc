import { describe, expect, it } from "vitest";
import { buildAuthRedirectSearch } from "@/helpers/auth/redirects";

describe("auth redirects", () => {
  it("keeps the safe destination and optional error in the login redirect", () => {
    expect(buildAuthRedirectSearch("/simulador?level=2", "configuration")).toBe(
      "?error=configuration&next=%2Fsimulador%3Flevel%3D2"
    );
  });

  it("omits the error parameter when no error is supplied", () => {
    expect(buildAuthRedirectSearch("/dashboard")).toBe("?next=%2Fdashboard");
  });
});
