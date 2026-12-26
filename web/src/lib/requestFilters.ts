import type { V2Query } from "@/api/v2/request";
import type { RequestMediaType } from "@/api/types";
import { tmdbGenresFor } from "@/lib/tmdbGenres";

export const ratings = {
  movie: ["G", "PG", "PG-13", "R", "NC-17", "NR"],
  series: ["TV-Y", "TV-Y7", "TV-G", "TV-PG", "TV-14", "TV-MA", "NR"],
};

export type FilterQuery = V2Query<"GET /api/v2/requests/discover/filter">;
export type Filters = {
  media_type: RequestMediaType;
  sort: "popularity" | "release_date" | "vote_average";
  ascending: boolean;
  from: string;
  to: string;
  region: string;
  language: string;
  studios: number[];
  studioNames: string[];
  networks: number[];
  providers: number[];
  genres: number[];
  ratings: string[];
  min_score: string;
  max_score: string;
  min_votes: string;
  min_runtime: string;
  max_runtime: string;
  hideAvailable: boolean;
};

export function readFilters(params: URLSearchParams): Filters {
  const kind = params.get("media_type") === "series" ? "series" : "movie";
  const sort = params.get("sort");
  const get = (name: string) => params.get(name) ?? "";
  const ids = (key: string) =>
    Array.from(
      new Set(
        params
          .getAll(key)
          .map(Number)
          .filter((n) => Number.isSafeInteger(n) && n > 0),
      ),
    ).slice(0, 20);
  const genres = tmdbGenresFor(kind);
  return {
    media_type: kind,
    sort: sort === "release_date" || sort === "vote_average" ? sort : "popularity",
    ascending: get("ascending") === "true",
    from: get("from"),
    to: get("to"),
    region: get("region") || "US",
    language: get("language"),
    genres: ids("genres").filter((id) => genres.some((g) => g.id === id)),
    studios: ids("studios"),
    studioNames: params.getAll("studioNames").slice(0, 20),
    networks: kind === "series" ? ids("networks") : [],
    providers: ids("providers"),
    ratings: params.getAll("ratings").filter((r) => ratings[kind].includes(r)),
    min_score: get("min_score"),
    max_score: get("max_score"),
    min_votes: get("min_votes"),
    min_runtime: get("min_runtime"),
    max_runtime: get("max_runtime"),
    hideAvailable: get("hideAvailable") === "true",
  };
}
export function filterParams(filters: Filters) {
  const params = new URLSearchParams();
  for (const [name, values] of Object.entries(filters)) {
    for (const value of Array.isArray(values) ? values : [values]) {
      if (
        value !== false &&
        value !== "" &&
        !(name === "region" && value === "US") &&
        !(name === "sort" && value === "popularity")
      )
        params.append(name, String(value));
    }
  }
  return params;
}

export function filterQuery(f: Filters): FilterQuery {
  const optional = (value: string) => (value === "" ? undefined : Number(value));
  return {
    media_type: f.media_type,
    sort: f.sort,
    ascending: f.ascending,
    region: f.region,
    language: f.language || undefined,
    from: f.from || undefined,
    to: f.to || undefined,
    genres: f.genres,
    networks: f.networks,
    studios: f.studios,
    providers: f.providers,
    ratings: f.ratings,
    min_score: optional(f.min_score),
    max_score: optional(f.max_score),
    min_votes: optional(f.min_votes),
    min_runtime: optional(f.min_runtime),
    max_runtime: optional(f.max_runtime),
  };
}

export function filterCount(f: Filters) {
  return [
    f.from || f.to,
    f.language,
    f.studios.length,
    f.networks.length,
    f.genres.length,
    f.ratings.length,
    f.providers.length,
    f.min_score || f.max_score,
    f.min_votes,
    f.min_runtime || f.max_runtime,
    f.hideAvailable,
  ].filter(Boolean).length;
}

export function invalidRange(f: Filters) {
  return Boolean(
    (f.to && f.from > f.to) ||
    (f.max_score && Number(f.min_score) > Number(f.max_score)) ||
    (f.max_runtime && Number(f.min_runtime) > Number(f.max_runtime)),
  );
}
