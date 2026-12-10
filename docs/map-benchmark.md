# Map experience benchmark

This is a set of 20 design references selected for relevance to IndiaMonitor. The review used public interfaces, product descriptions, and observable web assets. Products that require JavaScript, sign-in, or a native app received a lighter review.

| Reference | Pattern worth considering |
| --- | --- |
| [Hyderabad Startups Map](https://hyderabadstartupsmap.lol/) | Sector, area, and stage filters connect map pins to company profiles and openings. |
| [Bangalore Startup Map](https://www.bangalorestartupmap.com/) | One search and filter model supports both a map and a grid. |
| [Google Maps](https://www.google.com/maps) | Make the visible extent an explicit search scope. Keep place details anchored to their selection. |
| [Apple Maps](https://maps.apple.com/) | Give geography priority and let guides serve as entry points into discovery. |
| [OpenStreetMap](https://www.openstreetmap.org/) | Keep attribution visible and put contributions close to the map. |
| [HERE WeGo](https://wego.here.com/) | Keep search, place details, and journey actions distinct. |
| [Waze](https://www.waze.com/live-map/) | Make the immediate action clear when the map carries time-sensitive information. |
| [MapQuest](https://www.mapquest.com/) | Treat destination search and route planning as different tasks. Product-level reference. |
| [Mapy.com](https://mapy.com/en/) | Offer geographic detail appropriate to the task. Product-level reference. |
| [AllTrails](https://www.alltrails.com/) | Search by several kinds of place and surface decision-making details in results. |
| [Strava Maps](https://www.strava.com/maps) | Let the activity determine the discovery context. |
| [Komoot](https://www.komoot.com/discover) | Keep discovery and planning connected through routes and place details. |
| [Windy](https://www.windy.com/) | Keep map controls compact and attribution visible around dense information. |
| [Zoom Earth](https://zoom.earth/) | Name layers, units, and source models explicitly. |
| [USGS Earthquake Map](https://earthquake.usgs.gov/earthquakes/map/) | Use filters and a companion list for time-sensitive point events. |
| [NASA Worldview](https://worldview.earthdata.nasa.gov/) | Make geographic data layers and dates visible to the user. |
| [OpenInfraMap](https://openinframap.org/) | Reveal specialist detail at useful zoom levels. |
| [Mapillary](https://www.mapillary.com/app/) | Connect geographic selection to underlying evidence. |
| [Citymapper](https://citymapper.com/) | Keep comparison oriented around a user decision. |
| [Radio Garden](https://radio.garden/) | Make the map itself the discovery surface and disclose details progressively. |

Both startup sites serve Next.js assets. Bangalore responses identify Vercel. Hyderabad responses identify Cloudflare at the edge. Those signals do not establish the private backend or mapping engine.

IndiaMonitor keeps its local Leaflet renderer. The applied patterns are a map/list switch, explicit search of the visible area, source-linked results, and progressive place labels. Place labels use Natural Earth v5.1.2 populated places with the source and digest in `web/map-places.json`. They provide geographic context independently of listings and do not represent venue addresses or official boundaries.

At regional zoom, the atlas also shows Natural Earth's generalized river centerlines. The selected regional features originate from the v5.1.2 1:50m rivers and lake centerlines layer. The pinned source and archive content digest are recorded in `web/map-rivers.json`.
