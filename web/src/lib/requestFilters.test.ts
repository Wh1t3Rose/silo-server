import { expect, it } from "vitest";
import {
  filterCount,
  filterParams,
  filterQuery,
  readFilters,
  invalidRange,
} from "./requestFilters";
import { flattenResultPages } from "./mediaRequests";
import type { RequestMediaResult } from "@/api/types";

it("preserves multiple choices and numeric ranges across navigation without sending labels to TMDB", () => {
  const params = new URLSearchParams(
    "media_type=movie&studios=3&studioNames=Pixar&providers=8&providers=337&ratings=PG&ratings=G&genres=16&min_score=6.3&max_score=9&from=2011-05-03&to=2026-06-18&ascending=true&sort=release_date",
  );
  const f = readFilters(params);
  expect(readFilters(filterParams(f))).toEqual(f);
  expect(filterCount(f)).toBe(6);
  expect(filterQuery(f)).toMatchObject({
    genres: [16],
    studios: [3],
    ratings: ["PG", "G"],
    providers: [8, 337],
    min_score: 6.3,
    max_score: 9,
    ascending: true,
  });
  expect(filterQuery(f)).not.toHaveProperty("studioNames");
  expect(invalidRange({ ...f, to: "2010-01-01" })).toBe(true);
  expect(invalidRange({ ...f, max_score: "5" })).toBe(true);
});
it("keeps the first poster when a provider repeats a title across pages", () => {
  const a = { media_type: "movie", tmdb_id: 1, title: "A" } as RequestMediaResult;
  const b = { ...a, tmdb_id: 2, title: "B" };
  expect(
    flattenResultPages([
      { results: [a] },
      { results: [] },
      { results: [{ ...a, title: "duplicate" }, b] },
    ]),
  ).toEqual([a, b]);
});
