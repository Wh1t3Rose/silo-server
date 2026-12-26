# Filtered request discovery

This prototype exposes two read-only, profile-scoped operations. They require the same Requests permissions as the existing genre browser. The existing Discover layout remains available.

## GET /api/v2/requests/discover/filter

Pass `media_type=movie` or `media_type=series`. The first page is 1. Page numbers follow TMDB and stop at the smaller of 500 and `total_pages`. Use `page` to fetch subsequent results. Keep reading after a short or empty page because profile rules and exact rating checks can remove results. Each response uses Silo's existing RequestMediaPage shape, including availability and watchlist state.

| Query | Meaning |
| --- | --- |
| from, to | Inclusive YYYY-MM-DD bounds on primary release or first air date |
| sort, ascending | popularity, vote_average or release_date. Defaults to descending popularity |
| genres | Match all selected TMDB genre IDs |
| studios, providers, networks | Match any ID within each group. Networks apply to series |
| region | Two-letter streaming market, default US |
| ratings | Any selected US content rating for the media type. Profile limits remain in force |
| language | Original language (two-letter code) |
| min_score, max_score, min_votes | TMDB user score range and vote count threshold |
| min_runtime, max_runtime | Minute range |

Repeat a query parameter for multiple values. For example, `?media_type=movie&providers=337&genres=16&ratings=PG&ratings=G&min_score=6` browses animated films matching either rating. The web gallery can hide available titles locally.

## GET /api/v2/requests/discover/options

Use the same media_type and region to list regional streaming providers, including TMDB logo paths. Add `studio` with 2–80 characters to search production companies instead. The result is an items collection with numeric id and name. The provider list does not grant administrative access.
