import test from "node:test";
import assert from "node:assert/strict";
import { inScope, portfolio, portfolioState, projectScope, stepOf } from "../src/lib/stages.ts";

function project(id, value, area, status = "draft") {
  return { id, latest_total: value, latest_built_up_area_sqft: area, status, updated_at: "2026-12-0" + id };
}

const projects = [
  project("1", "2000000", 1000),
  project("2", "7500000", 2500),
  project("3", "500000", null, "approved"),
  project("4", null, 1600),
  project("5", "9000000", 1000, "archived"),
];

test("a failed project request never implies an empty workspace", () => {
  assert.equal(portfolioState("pending", 0), "loading");
  assert.equal(portfolioState("error", 0, 503), "unavailable");
  assert.equal(portfolioState("error", 0, 0), "unavailable");
  assert.equal(portfolioState("success", 0), "empty");
});

test("cached projects survive transient errors but disappear on loss of access", () => {
  assert.equal(portfolioState("error", 1, 503), "stale");
  assert.equal(portfolioState("error", 1, 0), "stale");
  assert.equal(portfolioState("error", 1, 401), "denied");
  assert.equal(portfolioState("error", 1, 403), "denied");
  assert.equal(portfolioState("success", 1), "ready");
});

test("value uses all estimates and unit cost weights only those with an area", () => {
  const result = portfolio(projects, [], true);
  assert.equal(result.total, 10000000);
  assert.equal(result.rate, 9500000 / 3500);
  assert.deepEqual(result.current.map(p => p.id), ["4", "3", "2", "1"]);
  for (const [scope, count] of [["current", result.current.length], ["valued", result.valued], ["measured", result.matched]]) {
    assert.equal(projects.filter(p => inScope(p, scope)).length, count);
  }
});

test("an unfinished stage takes priority over a rounded 100% reading", () => {
  const sites = [
    { project_id: "1", progress: 100, stage: "Finishes" },
    { project_id: "2", progress: 100, stage: null },
    { project_id: "5", progress: 20, stage: "Structure" },
  ];
  const { groups, runningSites } = portfolio(projects, sites, true);
  assert.deepEqual(runningSites, [sites[0]]);
  assert.deepEqual(groups.site, [projects[0]]);
  assert.deepEqual(groups.done, [projects[1]]);
  assert.deepEqual(groups.agreed, [projects[2]]);
  assert.deepEqual(groups.drawing, [projects[3]]);
});

test("a restricted view can show the stage without any monetary summaries or filters", () => {
  const { total, valued, rate, matched } = portfolio(projects, [], false);
  assert.deepEqual([total, valued, rate, matched], [null, 0, null, 0]);
  assert.equal(projectScope("measured", false), null);
  assert.equal(projectScope("valued", false), null);
  assert.equal(projectScope("current", false), "current");
  assert.equal(projectScope("constructor", true), null);
  assert.equal(stepOf({ ...projects[3], latest_estimate_at: "2026-01-01" }, new Map()), "priced");
});

test("missing and invalid prices stay distinct from a real zero estimate", () => {
  const missing = portfolio([project("1", " ", 50), project("2", "bad", 80)], [], true);
  assert.equal(missing.total, null);
  assert.equal(missing.rate, null);
  const zero = portfolio([project("1", "0", 50), project("2", "0", -5)], [], true);
  assert.equal(zero.total, 0);
  assert.equal(zero.rate, 0);
  assert.equal(zero.matched, 1);
});
