import { mountTrendChart } from '../electricity/trend-chart.js';

export function mountTrends(root, history, model, events, signal) {
  mountTrendChart(root, history, model, events, signal, {
    region:'roi', title:'REPUBLIC OF IRELAND ELECTRICITY',
    series:[['wind','Wind'],['solar','Solar'],['otherROI','Non-wind/solar generation'],['generation','Total ROI generation'],['demand','Electricity demand'],['eastWest','East-West Interconnector'],['greenlink','Greenlink Interconnector'],['northSouth','North-South Interconnector']],
    generation:['wind','solar','otherROI','generation'],
    interconnectors:['eastWest','greenlink','northSouth'],
  });
}
