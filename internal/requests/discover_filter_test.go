package requests

import (
	"context"
	"errors"
	"testing"
)

func TestFilteredDiscoveryRespectsProfileAndExactRatings(t *testing.T) {
	store := newFakeStore()
	store.settings.RequestsEnabled = true
	client := &certTMDBClient{fakeTMDBClient: fakeTMDBClient{discoverPage: discoverTestPage()}, certs: map[int]string{1: "G", 2: "R", 3: "PG"}}
	service := newRatedService(store, client, nil, "PG")
	filter := DiscoveryFilter{MediaType: MediaTypeMovie, Ratings: []string{"G", "R"}, From: "2001-01-01", To: "2002-12-31", MinScore: 6, MaxScore: 8, Providers: []int{8, 9}, Region: "US"}
	page, err := service.FilterDiscovery(context.Background(), testViewer(1), filter, 1)
	if err != nil {
		t.Fatal(err)
	}
	if len(page.Results) != 1 || page.Results[0].TMDBID != 1 || page.TotalPages != 10 {
		t.Fatalf("unexpected page: %+v", page)
	}
	p := client.gotDiscoverParams
	if p.CertificationLte != "PG" || p.ReleaseDateGte != filter.From || p.ReleaseDateLte != filter.To || p.VoteAverageGte != 6 || p.VoteAverageLte != 8 || len(p.WithWatchProviders) != 2 || p.WatchRegion != "US" {
		t.Fatalf("unexpected filters: %+v", p)
	}
	for _, bad := range []DiscoveryFilter{
		{MediaType: MediaTypeSeries, Ratings: []string{"PG"}},
		{MediaType: MediaTypeMovie, From: "2026-02-29"},
		{MediaType: MediaTypeMovie, From: "2026-02-01", To: "2025-01-01"},
		{MediaType: MediaTypeSeries, MinScore: 8, MaxScore: 5},
	} {
		if _, err := service.FilterDiscovery(context.Background(), testViewer(1), bad, 1); !errors.Is(err, ErrInvalidInput) {
			t.Errorf("accepted %#v: %v", bad, err)
		}
	}
}
