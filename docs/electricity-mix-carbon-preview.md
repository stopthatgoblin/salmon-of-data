# Electricity mix and carbon trends

Electricity mix and Carbon intensity sit alongside Generation, Demand and
Interconnectors in Trends on both regional dashboards. All five views share the
same line-chart renderer, year controls, tooltips and PNG/SVG/CSV downloads.
Daily/monthly mix uses the existing production history feed. Annual publications
are refreshed manually.

| Series | NI history | ROI history |
|---|---|---|
| Daily mix | 21 May 2025 onward | 29 May 2025 onward |
| Monthly mix | June 2025 onward | June 2025 onward |
| Annual mix | 2014–2025 | 1990–2025 |
| Annual carbon intensity | 2004–2024 | 1990–2025 |

Daily/monthly mix uses the existing accepted regional history and matching complete
generation, wind and solar days. Shares are ratios of energy totals. Monthly rows
require 95% of elapsed days. Missing periods remain gaps in the line.
Annual mix uses published totals, with imports removed from demand to obtain local
generation. Other is the balance after wind and solar.

Annual mix and ROI CO₂ intensity come from EirGrid's **System and Renewable Data
Summary Report V31**, Fuel Mix & CO2 sheet (SEAI data for ROI). NI intensity comes
from **DAERA Carbon Intensity Indicators 2026**, Figure 2.1. NI reports gCO₂e/kWh;
ROI reports gCO₂/kWh. The intensity summary averages the published annual values.
Daily/monthly carbon figures are not included. Public Smart Grid carbon actual
queries and the legacy service did not supply usable historical readings during
this review.

The retained source files and hashes are in `outputs/electricity-mix-carbon/`.
`electricity/build_mix_carbon.py` extracts the two public `mix-carbon.json` files
from that archive, using openpyxl. This script does not fetch data or publish it.
The interval workbooks downloaded during research are not used in the tables.

Collection: daily/monthly mix reads the same automatically collected history as
the original grid charts. It needs no separate upstream collector. Annual mix
and carbon use publication snapshots and are updated manually when a new edition
is published. This is intentional: release-calendar checks can guide periodic
updates without adding another collector or changing the existing schedule.

Local review: run the normal site build, then `node scripts/serve.mjs` and open
`http://127.0.0.1:3100/dashboards/ni-electricity/#trends` or the ROI equivalent.
Use Node 22.13 or newer. The overview, collectors and API schemas are unchanged.
Electricity mix offers wind + solar, wind, solar and other as percentages.
Annual mix uses official totals; the headline weights energy, rather than
averaging percentages. Carbon offers its populated annual series only.

Validation: 15 targeted tests, TypeScript check, production build and browser
checks of both regions, including source/period/year changes and navigation back
to the original grid charts.
