import { mountTrendChart } from '../electricity/trend-chart.js';

export function mountTrends(root, history, model, events, signal) {
  mountTrendChart(root, history, model, events, signal, {
    region:'ni', title:'NORTHERN IRELAND ELECTRICITY',
    series:[['wind','Wind'],['solar','Solar'],['otherNI','Non-renewables and other'],['generation','Total NI generation'],['demand','Electricity demand'],['moyle','Moyle Interconnector'],['northSouth','North-South Interconnector']],
    generation:['wind','solar','otherNI','generation'],
    interconnectors:['moyle','northSouth'],
  });
}
