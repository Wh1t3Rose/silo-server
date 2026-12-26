package apiv2

import (
	"context"
	"net/http"
	"strings"

	mediarequests "github.com/Silo-Server/silo-server/internal/requests"
)

type FilterDiscoveryInput struct {
	Ascending  bool     `query:"ascending"`
	MediaType  string   `query:"media_type" enum:"movie,series" required:"true"`
	Sort       string   `query:"sort" enum:"popularity,vote_average,release_date" default:"popularity"`
	From       string   `query:"from" maxLength:"10" doc:"Inclusive release date or first air date, YYYY-MM-DD"`
	To         string   `query:"to" maxLength:"10" doc:"Inclusive release date or first air date, YYYY-MM-DD"`
	Region     string   `query:"region" pattern:"^[A-Z]{2}$" default:"US"`
	Language   string   `query:"language" pattern:"^[a-z]{2}$"`
	Genres     []int    `query:"genres,explode" maxItems:"20" doc:"All selected TMDB genres"`
	Studios    []int    `query:"studios,explode" maxItems:"20"`
	Networks   []int    `query:"networks,explode" maxItems:"20"`
	Providers  []int    `query:"providers,explode" maxItems:"20"`
	Ratings    []string `query:"ratings,explode" maxItems:"7" doc:"Any selected US content rating"`
	MinScore   float64  `query:"min_score" minimum:"0" maximum:"10"`
	MaxScore   float64  `query:"max_score" minimum:"0.1" maximum:"10"`
	MinVotes   int      `query:"min_votes" minimum:"0" maximum:"10000000"`
	MinRuntime int      `query:"min_runtime" minimum:"1" maximum:"9999"`
	MaxRuntime int      `query:"max_runtime" minimum:"1" maximum:"9999"`
	Page       int      `query:"page" minimum:"1" maximum:"500" default:"1"`
}

type DiscoveryOptionsInput struct {
	MediaType string `query:"media_type" enum:"movie,series" required:"true"`
	Region    string `query:"region" pattern:"^[A-Z]{2}$" default:"US"`
	Studio    string `query:"studio" minLength:"2" maxLength:"80" doc:"Search studio names instead of listing regional streaming services"`
}

type DiscoveryOption struct {
	ID       int    `json:"id" doc:"TMDB ID"`
	Name     string `json:"name"`
	LogoPath string `json:"logo_path,omitempty"`
}
type DiscoveryOptionsOutput struct{ Body Collection[DiscoveryOption] }

func registerDiscoveryFilters(reg *Registry) {
	filter := humaOp(http.MethodGet, Prefix+"/requests/discover/filter", "filterRequestDiscovery", requestsTag, "Browse movies or series using combined discovery filters.")
	filter.Errors = []int{http.StatusConflict}
	Register(reg, Operation{Operation: filter, Class: ClassProfileScoped, ServiceBacked: true, Origins: grantedRequests}, reg.filterDiscovery)
	options := humaOp(http.MethodGet, Prefix+"/requests/discover/options", "listDiscoveryOptions", requestsTag, "List streaming services or search for a studio.")
	options.Errors = []int{http.StatusConflict}
	Register(reg, Operation{Operation: options, Class: ClassProfileScoped, ServiceBacked: true, Origins: grantedRequests}, reg.discoveryOptions)
}

func (reg *Registry) filterDiscovery(ctx context.Context, in *FilterDiscoveryInput) (*RequestMediaPageOutput, error) {
	svc, viewer, p := reg.requestViewer(ctx)
	if p != nil {
		return nil, p
	}
	page, err := svc.FilterDiscovery(ctx, viewer, mediarequests.DiscoveryFilter{
		MediaType: mediarequests.MediaType(in.MediaType), Sort: in.Sort, Ascending: in.Ascending, From: in.From, To: in.To,
		Region: in.Region, Language: in.Language, Genres: in.Genres, Studios: in.Studios, Networks: in.Networks, Providers: in.Providers, Ratings: in.Ratings,
		MinScore: in.MinScore, MaxScore: in.MaxScore, MinVotes: in.MinVotes, MinRuntime: in.MinRuntime, MaxRuntime: in.MaxRuntime,
	}, in.Page)
	if err != nil {
		return nil, requestProblem(err)
	}
	out := requestMediaPageOf(page)
	reg.markInWatchlist(ctx, watchlistMarksOf(out.Results))
	return &RequestMediaPageOutput{Body: out}, nil
}

func (reg *Registry) discoveryOptions(ctx context.Context, in *DiscoveryOptionsInput) (*DiscoveryOptionsOutput, error) {
	svc, viewer, p := reg.requestViewer(ctx)
	if p != nil {
		return nil, p
	}
	options, err := svc.DiscoveryOptions(ctx, viewer, mediarequests.MediaType(in.MediaType), in.Region, strings.TrimSpace(in.Studio))
	if err != nil {
		return nil, requestProblem(err)
	}
	items := make([]DiscoveryOption, 0, len(options))
	for _, o := range options {
		items = append(items, DiscoveryOption{ID: o.ID, Name: o.Name, LogoPath: o.LogoPath})
	}
	return &DiscoveryOptionsOutput{Body: NewCollection(items)}, nil
}
