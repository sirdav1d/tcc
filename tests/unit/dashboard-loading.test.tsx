import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import DashboardLoading from "@/app/(private)/(shell)/dashboard/loading";

afterEach(cleanup);

it("announces the overview as loading without exposing indicators before the data", () => {
  render(<DashboardLoading />);
  expect(screen.getByRole("main").getAttribute("aria-busy")).toBe("true");
  expect(screen.getAllByRole("status").length).toBeGreaterThan(0);
  expect(screen.queryAllByRole("meter")).toHaveLength(0);
  expect(screen.queryAllByRole("table")).toHaveLength(0);
});
