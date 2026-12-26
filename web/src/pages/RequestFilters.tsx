import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronDown, Funnel, X } from "lucide-react";
import { v2 } from "@/api/v2/request";
import type { RequestMediaType } from "@/api/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetTrigger,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
} from "@/components/ui/sheet";
import { useDiscoverNetworks, useDiscoverStudios } from "@/hooks/queries/useRequests";
import { useCurrentProfile } from "@/hooks/useCurrentProfile";
import { useDebounce } from "@/hooks/useDebounce";
import { useAppLanguage, useT } from "@/i18n";
import { tmdbImageURL } from "@/lib/mediaRequests";
import { ROUTING_COUNTRIES, ROUTING_LANGUAGES } from "@/lib/requestRoutingOptions";
import {
  filterCount,
  invalidRange,
  ratings,
  readFilters,
  type Filters,
} from "@/lib/requestFilters";
import { tmdbGenresFor } from "@/lib/tmdbGenres";
import { cn } from "@/lib/utils";

const selectStyle = "bg-background border-input h-10 w-full rounded-md border px-2 text-sm";
function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="mb-2 text-sm font-semibold">{label}</legend>
      {children}
    </fieldset>
  );
}
function Choice({
  active,
  children,
  click,
  disabled = false,
}: {
  active: boolean;
  children: ReactNode;
  click: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={click}
      disabled={disabled}
      className={cn(
        "inline-flex min-h-8 items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition-colors disabled:opacity-50",
        active
          ? "bg-primary text-primary-foreground border-transparent"
          : "bg-muted/50 hover:bg-muted border-border",
      )}
    >
      {children}
      {active && <X aria-hidden className="size-3" />}
    </button>
  );
}
function toggle<T>(arr: T[], id: T) {
  return arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id];
}

type SetFilters = (patch: Partial<Filters>) => void;
function useOptions(f: Filters, studio?: string) {
  const { profile } = useCurrentProfile();
  const query = { media_type: f.media_type, region: f.region, studio };
  return useQuery({
    queryKey: ["requests", "filterOptions", profile?.id, query],
    queryFn: ({ signal }) =>
      v2("GET /api/v2/requests/discover/options", { query, signal }).then((p) => p.items),
    enabled: Boolean(profile?.id) && (studio === undefined || studio.length >= 2),
    staleTime: 30 * 60_000,
    retry: 1,
  });
}

function Studios({ f, set }: { f: Filters; set: SetFilters }) {
  const t = useT();
  const [text, setText] = useState("");
  const term = useDebounce(text.trim(), 300);
  const search = useOptions(f, term);
  const studios = useDiscoverStudios();
  const defaults = (studios.data ?? []).map((s) => ({ id: s.tmdb_id ?? 0, name: s.display_name }));
  const options = term.length >= 2 ? (search.data ?? []) : defaults;
  const selected = f.studios.map((id, i) => ({
    id,
    name: f.studioNames[i] || defaults.find((s) => s.id === id)?.name || "#" + id,
  }));
  return (
    <Group label={t("web.requests.filters.studios")}>
      <Input
        type="search"
        aria-label={t("web.requests.filters.search")}
        placeholder={t("web.requests.filters.search")}
        value={text}
        maxLength={80}
        onChange={(e) => setText(e.target.value)}
      />
      <div className="flex flex-wrap gap-1.5">
        {[...selected, ...options.filter((o) => o.id > 0 && !f.studios.includes(o.id))].map((o) => {
          const active = f.studios.includes(o.id);
          return (
            <Choice
              key={o.id}
              active={active}
              disabled={!active && selected.length >= 20}
              click={() => {
                const next = active ? selected.filter((s) => s.id !== o.id) : [...selected, o];
                set({ studios: next.map((s) => s.id), studioNames: next.map((s) => s.name) });
              }}
            >
              {o.name}
            </Choice>
          );
        })}
      </div>
      {term.length === 1 && (
        <p className="text-muted-foreground text-xs">{t("web.requests.filters.hint")}</p>
      )}
      {term.length >= 2 && (
        <p role="status" className="text-muted-foreground text-xs">
          {search.isError
            ? t("web.requests.filters.optionsError")
            : search.isPending
              ? t("web.requests.browse.loading")
              : !options.length
                ? t("web.requests.filters.noMatch")
                : null}
        </p>
      )}
    </Group>
  );
}

// Keep major services visible in the first four rows. TMDB returns different
// names and availability per region, and its global sort can bury local options.
const featured = [
  "Netflix",
  "Amazon Prime Video",
  "Apple TV",
  "Apple TV Plus",
  "Disney Plus",
  "Hulu",
  "HBO Max",
  "Max",
  "Peacock",
  "Paramount Plus",
  "Crunchyroll",
  "fuboTV",
  "Tubi TV",
  "Pluto TV",
  "Plex",
  "MGM Plus",
  "BritBox",
  "Starz",
  "MUBI",
  "Shudder",
  "AMC Plus",
  "Apple TV Store",
  "Google Play Movies",
];
function serviceName(name: string) {
  return name.toLowerCase().replaceAll("+", "plus").replaceAll(" ", "");
}
const priority = new Map(featured.map((name, i) => [serviceName(name), i]));
function serviceRank(name: string) {
  return priority.get(serviceName(name)) ?? priority.size;
}

function Services({ f, set }: { f: Filters; set: SetFilters }) {
  const t = useT();
  const locale = useAppLanguage();
  const countries = new Intl.DisplayNames([locale], { type: "region" });
  const providers = useOptions(f);
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState(false);
  const term = serviceName(search.trim());
  const list = (providers.data ?? [])
    .filter((p) => serviceName(p.name).includes(term))
    .sort((a, b) => serviceRank(a.name) - serviceRank(b.name));
  const visible =
    expanded || search ? list : list.filter((o, i) => i < 24 || f.providers.includes(o.id));
  return (
    <Group label={t("web.requests.filters.providers")}>
      <select
        aria-label={t("web.requests.filters.region")}
        value={f.region}
        className={selectStyle}
        onChange={(e) => {
          set({ region: e.target.value, providers: [] });
          setSearch("");
          setExpanded(false);
        }}
      >
        {ROUTING_COUNTRIES.map((c) => (
          <option key={c.code} value={c.code}>
            {countries.of(c.code)}
          </option>
        ))}
      </select>
      <Input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        aria-label={t("web.requests.filters.find")}
        placeholder={t("web.requests.filters.find")}
      />
      {providers.isError ? (
        <Button type="button" variant="outline" onClick={() => void providers.refetch()}>
          {t("common.tryAgain")}
        </Button>
      ) : providers.isPending ? (
        <p role="status">{t("web.requests.browse.loading")}</p>
      ) : !list.length ? (
        <p className="text-muted-foreground text-xs">{t("web.requests.filters.noMatch")}</p>
      ) : null}
      <div className="grid grid-cols-6 gap-1.5 pt-1">
        {visible.map((p) => {
          const active = f.providers.includes(p.id);
          const url = tmdbImageURL(p.logo_path, "w92");
          return (
            <button
              type="button"
              aria-pressed={active}
              aria-label={p.name}
              title={p.name}
              key={p.id}
              disabled={!active && f.providers.length >= 20}
              onClick={() => set({ providers: toggle(f.providers, p.id) })}
              className={cn(
                "relative flex aspect-square items-center justify-center rounded-lg border p-1.5 transition-colors disabled:opacity-50",
                active
                  ? "border-primary bg-primary/20 ring-primary ring-1"
                  : "bg-muted/70 hover:bg-muted border-border",
              )}
            >
              {url ? (
                <img
                  className="aspect-square w-full rounded-md"
                  src={url}
                  loading="lazy"
                  alt={p.name}
                />
              ) : (
                <span className="line-clamp-2 text-[0.625rem]">{p.name}</span>
              )}
              {active && (
                <Check
                  className="request-check bg-primary text-primary-foreground absolute -start-1 -top-1 size-4 rounded-full p-0.5"
                  strokeWidth={3}
                />
              )}
            </button>
          );
        })}
      </div>
      {!search && list.length > 24 && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="w-full"
          onClick={() => setExpanded(!expanded)}
        >
          <ChevronDown className={expanded ? "rotate-180" : ""} />
          {expanded ? t("web.requests.filters.less") : t("web.requests.filters.more")}
        </Button>
      )}
      {f.providers.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {f.providers.map((id) => (
            <Choice key={id} active click={() => set({ providers: toggle(f.providers, id) })}>
              {providers.data?.find((p) => p.id === id)?.name ?? String(id)}
            </Choice>
          ))}
        </div>
      )}
      <p className="text-muted-foreground text-xs">{t("web.requests.filters.attribution")}</p>
    </Group>
  );
}

function FilterForm({ initial, apply }: { initial: Filters; apply: (f: Filters) => void }) {
  const t = useT();
  const locale = useAppLanguage();
  const languages = new Intl.DisplayNames([locale], { type: "language" });
  const [f, update] = useState(initial);
  const set: SetFilters = (patch) => update((old) => ({ ...old, ...patch }));
  const series = f.media_type === "series";
  const networks = useDiscoverNetworks({ enabled: series });
  const invalid = invalidRange(f);
  const count = filterCount(f);
  function changeKind(kind: RequestMediaType) {
    if (kind !== f.media_type)
      set({ media_type: kind, genres: [], networks: [], ratings: [], providers: [] });
  }
  function range(
    label: string,
    low: "from" | "min_score" | "min_runtime",
    high: "to" | "max_score" | "max_runtime",
  ) {
    const date = low === "from";
    return (
      <Group label={label}>
        <div className="grid grid-cols-2 gap-3">
          {([low, high] as const).map((k, i) => {
            const side = date
              ? i
                ? t("web.catalog.rules.rangeTo")
                : t("web.catalog.rules.rangeFrom")
              : i
                ? t("web.requests.filters.max")
                : t("web.requests.filters.min");
            return (
              <label key={k} className="text-muted-foreground min-w-0 space-y-1 text-xs">
                <span>{side}</span>
                <Input
                  type={date ? "date" : "number"}
                  value={f[k]}
                  aria-label={[label, side].join(" ")}
                  className="text-foreground h-10 px-2 text-sm [color-scheme:inherit]"
                  onChange={(e) => set({ [k]: e.target.value })}
                  {...(date
                    ? {}
                    : low === "min_score"
                      ? { min: i ? 0.1 : 0, max: 10, step: 0.1, placeholder: i ? "10" : "0" }
                      : { min: 1, max: 9999 })}
                />
              </label>
            );
          })}
        </div>
      </Group>
    );
  }
  return (
    <form
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={(e) => {
        e.preventDefault();
        if (!invalid) apply(f);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" && e.target instanceof HTMLInputElement && e.target.type === "search")
          e.preventDefault();
      }}
    >
      <SheetHeader className="gap-0.5 border-b px-5 py-4">
        <SheetTitle className="text-xl">{t("web.catalog.filters.heading")}</SheetTitle>
        <SheetDescription>{t("web.requests.filters.active", { count })}</SheetDescription>
      </SheetHeader>
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 py-4">
        <div className="bg-muted grid grid-cols-2 gap-1 rounded-lg p-1">
          {(["movie", "series"] as const).map((kind) => (
            <Button
              type="button"
              aria-pressed={kind === f.media_type}
              key={kind}
              variant={kind === f.media_type ? "secondary" : "ghost"}
              className={kind === f.media_type ? "bg-background shadow" : ""}
              onClick={() => changeKind(kind)}
            >
              {kind === "movie" ? t("web.requests.browse.movies") : t("web.requests.browse.series")}
            </Button>
          ))}
        </div>
        {range(
          series ? t("web.requests.filters.first") : t("web.requests.filters.date"),
          "from",
          "to",
        )}
        <Studios f={f} set={set} />
        {series && (
          <Group label={t("web.requests.filters.network")}>
            <div className="flex flex-wrap gap-1.5">
              {networks.data?.map((n) =>
                n.tmdb_id ? (
                  <Choice
                    key={n.slug}
                    active={f.networks.includes(n.tmdb_id)}
                    click={() => set({ networks: toggle(f.networks, n.tmdb_id!) })}
                  >
                    {n.display_name}
                  </Choice>
                ) : null,
              )}
            </div>
          </Group>
        )}
        <Group label={t("web.requests.filters.genres")}>
          <div className="flex flex-wrap gap-1.5">
            {tmdbGenresFor(f.media_type).map((g) => (
              <Choice
                key={g.id}
                active={f.genres.includes(g.id)}
                click={() => set({ genres: toggle(f.genres, g.id) })}
              >
                {g.name}
              </Choice>
            ))}
          </div>
        </Group>
        <Group label={t("web.requests.filters.ratings")}>
          <div className="flex flex-wrap gap-1.5">
            {ratings[f.media_type].map((r) => (
              <Choice
                key={r}
                active={f.ratings.includes(r)}
                click={() => set({ ratings: toggle(f.ratings, r) })}
              >
                {r}
              </Choice>
            ))}
          </div>
        </Group>
        <Services f={f} set={set} />
        {range(t("web.requests.filters.score"), "min_score", "max_score")}
        <label className="block space-y-2 text-sm font-semibold">
          {t("web.requests.filters.minVotes")}
          <Input
            type="number"
            min={0}
            max={10000000}
            className="mt-2 font-normal"
            value={f.min_votes}
            onChange={(e) => set({ min_votes: e.target.value })}
          />
        </label>
        {range(t("web.requests.filters.runtime"), "min_runtime", "max_runtime")}
        <label className="block text-sm font-semibold">
          {t("web.requests.filters.language")}
          <select
            className={cn(selectStyle, "mt-2 font-normal")}
            value={f.language}
            onChange={(e) => set({ language: e.target.value })}
          >
            <option value="">{t("web.requests.filters.any")}</option>
            {ROUTING_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {languages.of(l.code)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 py-1 text-sm">
          <input
            type="checkbox"
            className="accent-primary size-4"
            checked={f.hideAvailable}
            onChange={(e) => set({ hideAvailable: e.target.checked })}
          />
          {t("web.requests.filters.unavailable")}
        </label>
      </div>
      <SheetFooter className="border-t pb-[max(1rem,env(safe-area-inset-bottom))]">
        {invalid && (
          <p role="alert" className="text-destructive text-sm">
            {t("web.requests.filters.range")}
          </p>
        )}
        {(f.providers.length >= 20 || f.studios.length >= 20) && (
          <p role="status">{t("web.requests.filters.limit")}</p>
        )}
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            onClick={() =>
              update({ ...readFilters(new URLSearchParams()), media_type: f.media_type })
            }
          >
            {t("web.requests.filters.clear")}
          </Button>
          <Button type="submit" className="flex-1" disabled={invalid}>
            {t("web.requests.filters.apply")}
          </Button>
        </div>
      </SheetFooter>
    </form>
  );
}

export default function RequestFilters({
  value,
  apply,
  className,
}: {
  value: Filters;
  apply: (f: Filters) => void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const count = filterCount(value);
  const t = useT();
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="outline" className={className}>
          <Funnel className={count ? "fill-current" : ""} />
          {count ? t("web.requests.filters.active", { count }) : t("web.catalog.filters.open")}
        </Button>
      </SheetTrigger>
      <SheetContent className="request-sheet inset-y-0 w-full gap-0 p-0 sm:inset-y-2 sm:end-2 sm:h-auto sm:max-w-[clamp(350px,50vw,420px)] sm:rounded-xl sm:border">
        <FilterForm
          initial={value}
          apply={(next) => {
            setOpen(false);
            apply(next);
          }}
        />
      </SheetContent>
    </Sheet>
  );
}
