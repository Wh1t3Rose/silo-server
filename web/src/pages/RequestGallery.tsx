import { useInfiniteQuery } from "@tanstack/react-query";
import { memo, useMemo } from "react";
import { ArrowDownWideNarrow, ArrowUpNarrowWide, Star, X } from "lucide-react";
import type { RequestMediaResult } from "@/api/types";
import { v2 } from "@/api/v2/request";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { RequestResultsLoadMore } from "@/components/RequestResultsGrid";
import { WatchlistAction } from "@/components/RequestPosterCard";
import { RequestStatusBadge } from "@/components/RequestStatusBadge";
import MediaCardArtwork from "@/components/MediaCardArtwork";
import ScrollToTopButton from "@/components/ScrollToTopButton";
import ViewTransitionLink from "@/components/ViewTransitionLink";
import { useCurrentProfile } from "@/hooks/useCurrentProfile";
import { useWatchlistTitleToggle } from "@/hooks/useWatchlistTitleToggle";
import { requestKeys } from "@/hooks/queries/keys";
import { useT, useAppLanguage } from "@/i18n";
import {
  flattenResultPages,
  formatMediaType,
  requestDetailHref,
  requestDisplayState,
  tmdbImageURL,
  tmdbPageCount,
} from "@/lib/mediaRequests";
import { filterQuery, filterCount, type Filters } from "@/lib/requestFilters";
import { cn } from "@/lib/utils";
import RequestFilters from "./RequestFilters";

const GalleryPoster = memo(function GalleryPoster({
  item,
  toggle,
  pending,
}: {
  item: RequestMediaResult;
  toggle?: ReturnType<typeof useWatchlistTitleToggle>["toggle"];
  pending: boolean;
}) {
  const t = useT();
  const locale = useAppLanguage();

  const state = item.request.status
    ? requestDisplayState(item.request.status, undefined, item.request.state)
    : item.availability === "available"
      ? "available"
      : undefined;
  const type = formatMediaType(item.media_type);
  const meta = [type, item.year].filter(Boolean).join(" · ");
  return (
    <div className="request-poster media-card group/card relative aspect-[2/3] min-w-0 rounded-xl ring-1 ring-white/10 [content-visibility:auto]">
      <ViewTransitionLink
        to={requestDetailHref(item.media_type, item.tmdb_id)}
        aria-label={t("web.requests.card.label", { title: item.title, meta })}
        className="group focus-visible:ring-primary relative block overflow-hidden rounded-xl focus-visible:ring-2"
      >
        <MediaCardArtwork
          src={tmdbImageURL(item.poster_path)}
          alt={item.title}
          mediaType={item.media_type}
          lazy
          scrim="none"
        />
        <div className="pointer-events-none absolute inset-x-2 top-2 flex items-start justify-between gap-1">
          <span
            className={cn(
              "shrink-0 rounded-full px-2 py-0.5 text-[0.65rem] font-semibold tracking-wide text-white uppercase shadow-sm backdrop-blur",
              item.media_type === "movie" ? "bg-blue-600/85" : "bg-violet-600/85",
            )}
          >
            {type}
          </span>
          {state && <RequestStatusBadge state={state} overlay className="min-w-0 truncate" />}
        </div>
        <div
          className={cn(
            "pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/85 to-transparent px-3 pt-12 pb-3 text-white transition-opacity",
            item.poster_path &&
              "opacity-0 group-focus-within/card:opacity-100 group-hover/card:opacity-100",
          )}
        >
          <div className="line-clamp-2 text-sm font-semibold" dir="auto">
            {item.title}
          </div>
          <div className="mt-1 flex items-center gap-2 text-xs">
            {item.year}
            {item.vote_average ? (
              <span className="flex items-center gap-1" title={t("web.common.sort.tmdbRating")}>
                <Star aria-hidden className="size-3 fill-amber-400 text-amber-400" />
                {item.vote_average.toLocaleString(locale, { maximumFractionDigits: 1 })}
              </span>
            ) : null}
          </div>
        </div>
      </ViewTransitionLink>
      {toggle && (
        <div className="absolute end-1.5 bottom-1.5">
          <WatchlistAction
            title={item.title}
            inWatchlist={Boolean(item.in_watchlist)}
            pending={pending}
            onToggle={() => toggle(item)}
          />
        </div>
      )}
    </div>
  );
});

export default function RequestGallery({
  filters,
  apply,
  clear,
}: {
  filters: Filters;
  apply: (f: Filters) => void;
  clear: () => void;
}) {
  const t = useT();
  const { profile } = useCurrentProfile();
  const watchlist = useWatchlistTitleToggle();
  const query = filterQuery(filters);
  const result = useInfiniteQuery({
    queryKey: [...requestKeys.all, "filtered", profile?.id, query],
    enabled: Boolean(profile?.id),
    queryFn: async ({ pageParam, signal }) => {
      const p = await v2("GET /api/v2/requests/discover/filter", {
        query: { ...query, page: pageParam },
        signal,
      });
      return { ...p, results: p.results as RequestMediaResult[] };
    },
    initialPageParam: 1,
    getNextPageParam: (page, _, n) => (n < tmdbPageCount(page.total_pages) ? n + 1 : undefined),
    staleTime: 5 * 60_000,
    gcTime: 15 * 60_000,
    refetchOnWindowFocus: false,
  });
  const items = useMemo(() => {
    const all = flattenResultPages(result.data?.pages);
    return filters.hideAvailable ? all.filter((item) => item.availability !== "available") : all;
  }, [result.data, filters.hideAvailable]);
  const direction = filters.ascending
    ? t("web.requests.filters.ascending")
    : t("web.requests.filters.descending");
  const dateSort =
    filters.media_type === "movie"
      ? t("web.requests.filters.date")
      : t("web.requests.filters.first");
  const Arrow = filters.ascending ? ArrowUpNarrowWide : ArrowDownWideNarrow;
  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="border-input bg-background flex min-w-0 items-center rounded-md border shadow-xs sm:flex-[1.35]">
          <button
            type="button"
            className="border-border hover:bg-muted flex h-10 w-10 shrink-0 items-center justify-center border-e"
            aria-label={t("web.requests.filters.direction")}
            title={direction}
            onClick={() => apply({ ...filters, ascending: !filters.ascending })}
          >
            <Arrow className="request-sort-icon size-4" />
          </button>
          <select
            aria-label={t("web.requests.browse.sortBy")}
            value={filters.sort}
            onChange={(e) => apply({ ...filters, sort: e.target.value as Filters["sort"] })}
            className="bg-background h-10 w-full min-w-0 rounded-md px-2 text-sm"
          >
            <option value="popularity">
              {t("web.requests.browse.sortPopularity")} {direction}
            </option>
            <option value="vote_average">
              {t("web.requests.browse.sortRating")} {direction}
            </option>
            <option value="release_date">
              {dateSort} {direction}
            </option>
          </select>
        </div>
        <RequestFilters
          value={filters}
          apply={apply}
          className="h-[42px] w-full sm:w-auto sm:flex-1"
        />
        {filterCount(filters) > 0 && (
          <Button
            className="hidden sm:inline-flex"
            variant="ghost"
            size="icon"
            title={t("web.requests.filters.clear")}
            aria-label={t("web.requests.filters.clear")}
            onClick={clear}
          >
            <X />
          </Button>
        )}
      </div>
      {result.isError && !result.data ? (
        <div role="alert" className="space-y-3 py-10 text-center">
          <p>{t("web.requests.filters.error")}</p>
          <Button variant="outline" onClick={() => void result.refetch()}>
            {t("common.tryAgain")}
          </Button>
        </div>
      ) : !result.isPending && !items.length && !result.hasNextPage ? (
        <div className="space-y-3 py-10 text-center">
          <p>{t("web.requests.filters.empty")}</p>
          <Button variant="outline" onClick={clear}>
            {t("web.requests.filters.clear")}
          </Button>
        </div>
      ) : (
        <>
          <div className="@container">
            <div className="grid grid-cols-2 gap-3 @min-[480px]:grid-cols-3 @min-[560px]:grid-cols-4 @min-[680px]:grid-cols-5 @min-[900px]:gap-4 @min-[1260px]:grid-cols-6 @min-[1520px]:grid-cols-7 @min-[1800px]:grid-cols-8">
              {items.map((item) => (
                <GalleryPoster
                  key={item.tmdb_id}
                  item={item}
                  toggle={watchlist.enabled ? watchlist.toggle : undefined}
                  pending={watchlist.isPending(item)}
                />
              ))}
              {(result.isPending || result.isFetchingNextPage) &&
                Array.from({ length: result.isPending ? 20 : 5 }, (_, i) => (
                  <Skeleton
                    key={"loading" + i}
                    className="request-placeholder aspect-[2/3] rounded-xl"
                  />
                ))}
            </div>
          </div>
          <RequestResultsLoadMore
            hasNextPage={result.hasNextPage}
            isFetchingNextPage={result.isFetchingNextPage}
            isError={result.isFetchNextPageError}
            onLoadMore={() => {
              if (!result.isFetchingNextPage) void result.fetchNextPage({ cancelRefetch: false });
            }}
          />
        </>
      )}
      <ScrollToTopButton />
    </div>
  );
}
