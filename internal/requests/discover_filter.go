package requests

import (
	"context"
	"fmt"
	"slices"
	"strings"
	"time"

	"github.com/Silo-Server/silo-server/internal/metadata/tmdb"
	"github.com/Silo-Server/silo-server/internal/requests/discoverrows"
)

// DiscoveryFilter applies only to this viewer's query. It never changes the shared layout.
type DiscoveryFilter struct {
	Ascending                            bool
	MediaType                            MediaType
	Sort, From, To, Language, Region     string
	Genres, Studios, Networks, Providers []int
	Ratings                              []string
	MinScore, MaxScore                   float64
	MinVotes, MinRuntime, MaxRuntime     int
}

func (f DiscoveryFilter) params() (tmdb.DiscoverParams, error) {
	var p tmdb.DiscoverParams
	kind := tmdbMediaType(f.MediaType)
	order, _, err := normalizeBrowseSort(f.Sort, kind)
	if err != nil {
		return p, err
	}
	if f.Ascending {
		order = strings.TrimSuffix(order, ".desc") + ".asc"
	}
	if (f.MediaType != MediaTypeSeries && f.MediaType != MediaTypeMovie) || (kind == "movie" && len(f.Networks) > 0) {
		return p, fmt.Errorf("%w: invalid media type or network", ErrInvalidInput)
	}
	for _, day := range []string{f.From, f.To} {
		if day != "" {
			if _, err := time.Parse(time.DateOnly, day); err != nil {
				return p, fmt.Errorf("%w: invalid date", ErrInvalidInput)
			}
		}
	}
	if f.To != "" && f.From > f.To {
		return p, fmt.Errorf("%w: invalid date range", ErrInvalidInput)
	}
	if f.MinScore < 0 || f.MinScore > 10 || f.MaxScore < 0 || f.MaxScore > 10 || (f.MaxScore > 0 && f.MinScore > f.MaxScore) || (f.MaxRuntime > 0 && f.MinRuntime > f.MaxRuntime) {
		return p, fmt.Errorf("%w: invalid filter range", ErrInvalidInput)
	}
	for _, ids := range [][]int{f.Studios, f.Genres, f.Networks, f.Providers} {
		for _, id := range ids {
			if id <= 0 || id > 2147483647 {
				return p, fmt.Errorf("%w: invalid filter ID", ErrInvalidInput)
			}
		}
	}
	for _, rating := range f.Ratings {
		if rating != "NR" && !slices.Contains(discoverrows.CertificationLadder(kind), rating) {
			return p, fmt.Errorf("%w: invalid rating", ErrInvalidInput)
		}
	}
	return tmdb.DiscoverParams{SortBy: order, ReleaseDateGte: f.From, ReleaseDateLte: f.To,
		WithCompanies: f.Studios, WithGenres: f.Genres, WithNetworks: f.Networks, WithWatchProviders: f.Providers,
		WatchRegion: strings.ToUpper(f.Region), OriginalLanguage: f.Language, Certifications: f.Ratings,
		VoteCountGte: f.MinVotes, VoteAverageGte: f.MinScore, VoteAverageLte: f.MaxScore,
		WithRuntimeGte: f.MinRuntime, WithRuntimeLte: f.MaxRuntime}, nil
}

func (s *Service) FilterDiscovery(ctx context.Context, v Viewer, f DiscoveryFilter, page int) (*MediaPage, error) {
	if s == nil || s.store == nil || s.tmdb == nil {
		return nil, fmt.Errorf("request service is not configured")
	}
	if err := s.ensureDiscoveryAllowed(ctx, v); err != nil {
		return nil, err
	}
	p, err := f.params()
	if err != nil {
		return nil, err
	}
	kind := tmdbMediaType(f.MediaType)
	params, ceiling, err := s.browseDiscoverParams(ctx, v, kind, p)
	if err != nil {
		return nil, err
	}
	raw, err := s.tmdb.DiscoverPage(ctx, kind, params, page)
	if err != nil {
		return nil, err
	}
	// A title can have several US ratings, and provider filtering may match
	// any one of them. Check the same canonical rating used for profiles.
	if len(f.Ratings) > 0 && raw != nil {
		raw, err = s.filterPageByRatings(ctx, raw, ceiling, f.Ratings)
		if err != nil {
			return nil, err
		}
		// The rating check above already enforced this viewer's ceiling.
		ceiling = ""
	}
	return s.enrichPageWithCeiling(ctx, v, raw, ceiling)
}

type DiscoveryOption struct {
	ID       int
	Name     string
	LogoPath string
}

type companySearcher interface {
	SearchCompanies(context.Context, string) ([]tmdb.Company, error)
}

// DiscoveryOptions returns services for the selected market, or studios matching a search.
func (s *Service) DiscoveryOptions(ctx context.Context, v Viewer, kind MediaType, region, studio string) ([]DiscoveryOption, error) {
	if err := s.ensureDiscoveryAllowed(ctx, v); err != nil {
		return nil, err
	}
	var out []DiscoveryOption
	if studio != "" {
		client, ok := s.tmdb.(companySearcher)
		if !ok {
			return nil, fmt.Errorf("requests: studio search unavailable")
		}
		companies, err := client.SearchCompanies(ctx, studio)
		if err != nil {
			return nil, err
		}
		for _, c := range companies {
			out = append(out, DiscoveryOption{ID: c.ID, Name: c.Name})
		}
	} else {
		client, ok := s.tmdb.(TMDBWatchProviderClient)
		if !ok {
			return nil, fmt.Errorf("requests: service list unavailable")
		}
		providers, err := client.WatchProviders(ctx, string(kind), strings.ToUpper(region))
		if err != nil {
			return nil, err
		}
		for _, p := range providers {
			out = append(out, DiscoveryOption{ID: p.ID, Name: p.Name, LogoPath: p.LogoPath})
		}
	}
	return out, nil
}
