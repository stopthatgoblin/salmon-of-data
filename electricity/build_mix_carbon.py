"""Build the local mix/carbon proposal from retained, published annual tables.

Run with a Python environment containing openpyxl. Raw workbooks remain in
outputs/electricity-mix-carbon/raw; only the small extracted datasets are public.
This does not publish or change the live collector.
"""
import csv
from datetime import datetime, timezone
import hashlib
import io
import json
from pathlib import Path
import openpyxl

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / 'outputs/electricity-mix-carbon/raw'
SUMMARY = 'System-and-Renewable-Data-Summary-Report-V31.xlsx'
SOURCE = 'https://cms.eirgrid.ie/sites/default/files/publications/' + SUMMARY
NI_SOURCE = 'https://datavis.nisra.gov.uk/daera/ni-carbon-intensity-indicators-2026.html'


def extract():
    book = openpyxl.load_workbook(RAW / SUMMARY, read_only=True, data_only=True)
    rows = list(book['Fuel Mix & CO2'].values)
    result = {}
    for region in ('ni', 'roi'):
        annual = []
        if region == 'roi':
            # Published SEAI volumes, not percentages or their subtotal rows.
            for col, year in enumerate(rows[154][1:], 1):
                if not isinstance(year, int):
                    continue
                demand, imports = rows[170][col], rows[169][col]
                wind, solar = rows[165][col], rows[166][col]
                if not all(isinstance(v, (int, float)) for v in (demand, imports, wind, solar)):
                    continue
                generation = demand - imports
                annual.append(dict(year=year, generationGwh=generation, windGwh=wind,
                    solarGwh=solar, otherGwh=generation-wind-solar))
        else:
            for col in range(25, 49, 2):
                year = rows[54][col]
                demand, imports = rows[66][col], rows[65][col]
                wind, solar = rows[60][col], rows[61][col]
                if not isinstance(year, int) or not all(isinstance(v, (int, float)) for v in (demand, imports, wind, solar)):
                    continue
                generation = demand - imports
                annual.append(dict(year=year, generationGwh=generation, windGwh=wind,
                    solarGwh=solar, otherGwh=generation-wind-solar))
        if region == 'roi':
            carbon = [dict(year=year, intensity=value) for year, value in zip(rows[183][1:], rows[184][1:])
                if isinstance(year, int) and isinstance(value, (int, float))]
            unit, carbon_source = 'gCO₂/kWh', SOURCE
            basis = 'CO₂ emissions per kWh of electricity generated. Published annual SEAI figures.'
        else:
            raw = (RAW / 'tl-demo-figure-2.1-december-2026.csv').read_bytes()
            carbon = [dict(year=int(row['Year']), intensity=float(row['Generation_intensity']))
                # This publication encodes ASCII characters as UTF-16LE but
                # inserts single-byte CRLF separators. Remove its NUL padding
                # before parsing; decoding the entire stream as UTF-16 loses
                # alternate rows at those separators.
                for row in csv.DictReader(io.StringIO(raw.replace(b'\x00', b'').decode('utf-8-sig')))]
            unit, carbon_source = 'gCO₂e/kWh', NI_SOURCE
            basis = 'Greenhouse-gas emissions per kWh of electricity generated. Published annual DAERA figures; includes gases beyond CO₂.'
        assert annual and carbon
        assert all(x['generationGwh'] > 0 and min(x['windGwh'], x['solarGwh'], x['otherGwh']) >= -0.01 for x in annual)
        result[region] = dict(schema=1, region=region, generatedAt=datetime.now(timezone.utc).isoformat(),
            annualMix=annual, annualCarbon=carbon, carbonUnit=unit, carbonBasis=basis,
            mixSource=SOURCE, carbonSource=carbon_source,
            intervalCarbonStatus='unavailable',
            intervalCarbonNote='Historical actuals could not be retrieved from the operator’s carbon feed for this preview. Daily and monthly carbon averages are unavailable; annual figures are from a separate official publication.',
            sourceFiles=[dict(file=f.name, sha256=hashlib.sha256(f.read_bytes()).hexdigest())
                for f in [RAW / SUMMARY] + ([RAW / 'tl-demo-figure-2.1-december-2026.csv'] if region == 'ni' else [])])
    book.close()
    return result


if __name__ == '__main__':
    for region, data in extract().items():
        target = ROOT / 'public/data' / f'{region}-electricity/mix-carbon.json'
        target.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':'), allow_nan=False) + '\n')
        print(region, 'annual mix:', data['annualMix'][0]['year'], '–', data['annualMix'][-1]['year'],
            'annual carbon:', data['annualCarbon'][0]['year'], '–', data['annualCarbon'][-1]['year'])
