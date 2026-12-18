# Aerovane implementation plan
The two PNGs define the desktop composition at 1344 × 756. Match the palette, typography, placement and shape of their controls over an illustrated demo map. Keep this sample separate from live planning. Its stylized road shapes, forecast, and timings are illustrative. Real trips use geocoded routes, ETA forecasts and geographic MapLibre layers. Select the corridor sun or moon card to change appearance independently of real forecast time. On small screens collapse the routes into a drawer.

## Rules from the assessment
Use the worst of wind, rain and snowfall at each checkpoint. Shared precipitation boundaries enter the higher category. The upper endpoints of Severe remain inclusive.

| Condition | Low | Moderate | High | Severe | No Travel |
| --- | --- | --- | --- | --- | --- |
| Wind mph | [0,25) | [25,35) | [35,45) | [45,55) | ≥55 |
| Rain in/h | [0,.1) | [.1,.25) | [.25,.5) | [.5,1] | >1 |
| Snow in/h | [0,.5) | [.5,1) | [1,2) | [2,3] | >3 |

Wind in [35,45) escalates to Severe above 40,000 lb. Wind in [45,55) escalates to No Travel above 30,000 lb. A single No Travel point excludes the route even at the destination. Never recommend when all are excluded. Sort eligible options by severe miles, high miles, distance-weighted mean tier (0–4), then minutes. Keep unrounded values for sorting.

Sample great-circle distances every 10, 25 or 50 miles plus both endpoints. Estimate ETA by distributing total driving time evenly by distance. Assign each segment its starting risk. Wind and visibility use the nearest hourly reading in UTC, with a half-hour tie rounded forward. Precipitation uses the total for the hour that contains the ETA. For example, the total tagged 14:00 covers 13:00–14:00, so 13:59 and 14:00 use that total and 14:01 uses the 15:00 total. Verify the published units for rain, showers and snowfall, convert supported units to inches, and add rain and showers to score liquid precipitation. [Open-Meteo hourly definitions](https://open-meteo.com/en/docs#hourly_parameter_definition)

Request up to 50 coordinates together and retain 49 forecast frames. Cache provider data independently of load. Report missing routes, upstream failures and unavailable hours explicitly. Try distinct intermediate waypoints if alternatives are scarce.

## Files
- backend/config configures Django, local cache and CORS.
- backend/routing_api contains routing_engine.py, services.py, views.py, urls.py and tests.py.
- frontend/src contains App, RouteSidebar, WindSpeedometerCard, ForecastDock, a sample illustration, a live map, theme and types.
- README.md covers setup, verification and limitations.

## Sample background
Built-in image generation, using the supplied light PNG as an edit target. The darker appearance uses the same geography.
> Precisely edit the attached light map screenshot to produce just its clean background, a 16:9 edge-to-edge base map asset for an app. Keep the exact same map scale, geographic layout, camera crop and alignment. Remove all UI panels, cards, legend, slider, inputs, truck, pins, labels, dots, text, highlighted/colored routes, dark dashed route, and the colorful weather heatmap. Seamlessly reconstruct the ordinary map behind them. Preserve the same soft warm ivory #f5f4ef ground, muted green-gray forested mountain ridge texture and sparse pale blue lakes (Great Salt Lake at x30% y40%), thin grey-white and grey-blue roads, state borders and a few small blue and red interstate shields. Very subtle terrain relief, delicate cartographic detail. No city names, no callouts, no icons, no colored routes, no menu, no map legend, no watermark, no outer frame. Flat clean map only.

Night variant, also built-in image generation.
> Edit image 1 (clean light map) by recoloring only to a charcoal dark night mode, using image 2 as the exact palette reference. Keep all of image 1's geographic features, framing, scale, positions, outlines, road details and aspect ratio identical. Very dark desaturated charcoal neutral #262626 land, subtle nearly black #1e201f forest and mountain ridge relief, deep muted navy-black #101a23 lakes and water. Thin 1px medium gray #636363 roads and state borders as in image 2. Preserve interstate shields. Just the full-bleed bare map background, no interface components from image 2, no highlighted routes, no labels, no weather overlay, no pins, no stars, no watermark.
