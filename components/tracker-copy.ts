type MetricCopy = {
  title?: string;
  definition: string;
  reading: string;
  scenarios?: [string, string, string];
  subject?: string;
};
export const aiMetricCopy: Record<string, MetricCopy> = {
  recruitment: {
    definition:
      'US job postings in software development, accounting, marketing, administration, customer service and banking & finance, compared with the overall jobs market.',
    reading:
      '100 means this group has kept pace with the overall market since February 2020. A falling line means it is falling behind.',
    scenarios: ['Recovery', 'Further decline', 'Steeper decline'],
    subject: 'The relative recruitment index',
  },
  graduates: {
    definition:
      'The unemployment rate for recent graduates aged 22–27, minus the rate for all graduates aged 22–65. Both groups exclude students.',
    reading:
      'A gap of 2 percentage points means recent-graduate unemployment is 2 points higher. A rising line means the gap is widening.',
    scenarios: ['Narrower gap', 'Wider gap', 'Much wider gap'],
    subject: 'The unemployment-rate gap',
  },
  underemployment: {
    definition:
      'The percentage of employed recent graduates aged 22–27 working in jobs that usually do not require a degree. Students are excluded.',
    reading:
      'A reading of 40% means 40 in every 100 employed recent graduates are in these jobs. A rising line means more graduates are working in roles that usually do not require their degree.',
    scenarios: ['Less mismatch', 'More mismatch', 'Much more mismatch'],
    subject: 'The share in non-graduate jobs',
  },
  hiring: {
    definition:
      'The hiring rate in US professional and business services compared with private-sector hiring overall. Uses three-month averages; the sector includes professional services, staffing agencies and administrative support.',
    reading:
      '100 represents the relative hiring rate in 2019. A falling line means hiring in this sector is falling behind the wider market.',
    scenarios: ['Hiring recovery', 'Further slowdown', 'Steeper slowdown'],
    subject: 'The relative hiring index',
  },
  employment: {
    definition:
      'US payroll jobs in professional, scientific and technical services as a share of all private-sector jobs, shown as an index. Covers fields including law, accounting, computing, consulting and engineering.',
    reading:
      '100 represents the sector’s employment share in 2019. A falling line means it is losing share, even if its job count is still growing.',
    scenarios: ['Gaining share', 'Losing share', 'Steeper loss of share'],
    subject: 'The relative employment index',
  },
  'real-pay': {
    definition:
      'Average hourly pay in US professional and business services, adjusted for consumer-price inflation. The sector includes professional services, staffing agencies and administrative support.',
    reading:
      '100 represents average purchasing power in 2019. A reading of 110 means an hour’s average pay buys 10% more than in 2019.',
    scenarios: ['Pay growth', 'Pay decline', 'Steeper pay decline'],
    subject: 'The real hourly pay index',
  },
  'canada-vacancies': {
    definition:
      'Computer, software and web-development vacancies as a percentage of all Canadian vacancies. Uses the latest four quarters of data.',
    reading:
      'A reading of 1.5% means 15 of every 1,000 vacancies are in this group. A falling line means its share of recruitment is shrinking.',
    scenarios: ['Recovery', 'Further decline', 'Steeper decline'],
    subject: 'The software-related vacancy share',
  },
  'canada-pay': {
    definition:
      'How much more Canadian computer, software and web-development vacancies offer per hour than the average vacancy. Compares four-quarter averages.',
    reading:
      'A premium of 60% means these jobs offer C$48 for every C$30 offered across all jobs. A falling line means the pay advantage is narrowing.',
    scenarios: ['Rising premium', 'Falling premium', 'Steeper fall'],
    subject: 'The offered-pay premium',
  },
};
export const climateMetricCopy: Record<string, MetricCopy> = {
  enso: {
    title: 'Pacific temperatures',
    definition:
      'NOAA’s RONI measures unusually warm or cool conditions in the central equatorial Pacific, adjusted for wider tropical warming. Each reading covers three months and is dated to the middle month.',
    reading:
      'Higher positive values indicate stronger El Niño conditions. Values are measured in °C relative to the adjusted average.',
  },
  food: {
    title: 'Global food prices',
    definition:
      'The FAO Food Price Index measures international prices of meat, dairy, cereals, vegetable oils and sugar.',
    reading:
      '100 represents the 2014–2016 average. A reading of 130 means prices are 30% higher. This measures traded commodities rather than supermarket prices.',
  },
  rice: {
    title: 'Rice prices',
    definition:
      'The international export price of Thai rice with 5% broken grains, measured in US dollars per tonne.',
    reading:
      'A rising line means this rice benchmark is becoming more expensive. Rice is a staple food in many import-dependent countries.',
  },
  maize: {
    title: 'Maize prices',
    definition:
      'An international maize price benchmark based on US exports, measured in US dollars per tonne.',
    reading:
      'Maize is used for food and animal feed. A rising line means higher costs for buyers of this grain.',
  },
  sugar: {
    title: 'Sugar prices',
    definition:
      'The international raw sugar price benchmark, measured in US dollars per kilogram.',
    reading:
      'A rising line means raw sugar is becoming more expensive for food and drink producers.',
  },
  palm: {
    title: 'Palm oil prices',
    definition:
      'The international palm oil price benchmark, measured in US dollars per tonne. Palm oil is used in cooking and food manufacturing.',
    reading:
      'A rising line means this ingredient is becoming more expensive. Southeast Asian production is exposed to changes in rainfall.',
  },
  coffee: {
    title: 'Robusta coffee prices',
    definition:
      'The international price of Robusta coffee beans, measured in US dollars per kilogram. Robusta is widely used in instant coffee and espresso blends.',
    reading:
      'A rising line means wholesale beans are becoming more expensive. The price paid in shops also includes processing, packaging and other costs.',
  },
  retail: {
    title: 'UK grocery prices',
    definition:
      'The ONS price index for food and non-alcoholic drinks bought by UK households.',
    reading:
      '100 represents 2015 prices. A reading of 150 means prices are 50% higher than in 2015. The chart shows the price level; a falling line means prices are falling.',
  },
};
