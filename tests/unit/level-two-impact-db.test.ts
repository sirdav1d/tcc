// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { levelTwoCase } from "./support/lead-case";
import {
  addSession, at, type Attempt, attemptsOfEarlierLevels, bootstrap, company, databaseAvailable, everyCriterion, include, includeBefore, levelFourSales, print, printedViews, readableView,
  type SaleDatabase, startSaleDatabase, state, told, unfinishedAttempt,
} from "./support/sale-db";

const migration = "20261230100000_level_two_impact_stage.sql";
const withImpact = (clueIds: string[], moment?: "ready" | "closed") => {
  const { scenario, ...rest } = state({ diagnosis: told(clueIds, moment) });
  return { ...rest, scenario: { leadCase: levelTwoCase, icp: scenario.icp } };
};
const problem = ["today-1", "today-2", "obstacle-1"];
const attempts: Attempt[] = [
  { label: "opened", session: 701, user: 31, level: 2, pedagogy: withImpact([]) },
  { label: "problem-told", session: 702, user: 32, level: 2, pedagogy: withImpact(problem) },
  { label: "all-told", session: 703, user: 33, level: 2, pedagogy: withImpact([...problem, "impact-1"], "ready") },
  { label: "boss", session: 704, user: 34, level: 2, phase: "boss", pedagogy: withImpact(problem) },
  { label: "lost", session: 705, user: 2, level: 2, status: "game_over", pedagogy: withImpact(problem, "closed") },
];
// Levels four and five take the case with the consequence too, and level five shows no stage.
const saleWithImpact = state({ sale: at("problem"), evidence: everyCriterion, diagnosis: told(problem) });
const sales: Attempt[] = [4, 5].map((level, index) => ({ label: `sale-${level}`, session: 706 + index, user: 35 + index, level, pedagogy: { ...saleWithImpact, scenario: { ...saleWithImpact.scenario, leadCase: levelTwoCase } } }));
const earlier = [...attemptsOfEarlierLevels, ...levelFourSales];

let database: SaleDatabase | undefined;
let output = "";
const viewOf = (label: string) => {
  const view = printedViews(output, "impact-json")[label];
  expect(view, `missing view ${label}`).toBeDefined();
  return view.diagnosis!;
};
const doneOf = (label: string) => viewOf(label).stages.map(({ id, done }) => `${id}:${done}`);

describe.skipIf(!databaseAvailable)("level 2 consequence stage database contract", () => {
  beforeAll(() => {
    database = startSaleDatabase();
    output = database.run([bootstrap, ...includeBefore(migration), company, unfinishedAttempt(4), ...earlier.map(addSession), print("before-json", earlier), include(migration),
      print("after-json", earlier), ...[...attempts, ...sales].map(addSession), print("impact-json", [...attempts, ...sales])]);
  }, 60_000);
  afterAll(() => database?.stop());

  it("keeps the view of every attempt from before", () => {
    const before = printedViews(output, "before-json");
    expect(Object.keys(before)).toHaveLength(earlier.length);
    expect(readableView(printedViews(output, "after-json"))).toEqual(readableView(before));
  });
  it("shows the consequence as the third stage, done only when the lead tells it", () => {
    expect(doneOf("opened")).toEqual(["today:false", "obstacle:false", "impact:false"]);
    for (const label of ["problem-told", "boss"]) expect(doneOf(label)).toEqual(["today:true", "obstacle:true", "impact:false"]);
    expect(doneOf("all-told")).toEqual(["today:true", "obstacle:true", "impact:true"]);
  });
  it("shows the three stages in the problem of level four, and none at level five", () => {
    expect(doneOf("sale-4")).toEqual(["today:true", "obstacle:true", "impact:false"]);
    expect(viewOf("sale-5")?.stages ?? []).toEqual([]);
  });
  it("suggests the consequence only after the problem is told, and never in the challenge", () => {
    const hintsOf = (label: string) => viewOf(label).hints.map(({ question }) => question).toSorted();
    expect(hintsOf("opened").some((question) => question.includes("impact"))).toBe(false);
    expect(hintsOf("problem-told")).toEqual(["Pergunta impact-1?", "Pergunta impact-2?"]);
    expect(hintsOf("boss")).toEqual([]);
  });
  it("tells at the end the consequence nobody discovered", () => {
    expect(viewOf("lost").result!.missed).toEqual([levelTwoCase.clues.find(({ id }) => id === "impact-1")!.fact]);
  });
});
