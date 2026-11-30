/**
 * Approximate city-centre coordinates (latitude, longitude) for the cities CollegeCompass covers.
 * Used only to rank colleges by distance ("nearby" and "near me"); distances are straight-line and approximate.
 */
export const CITY_COORDS: Record<string, [number, number]> = {
  visakhapatnam: [17.69, 83.22], vijayawada: [16.51, 80.65], guntur: [16.31, 80.44], tirupati: [13.63, 79.42], amaravati: [16.51, 80.52],
  itanagar: [27.08, 93.61], guwahati: [26.14, 91.74], dispur: [26.14, 91.79], dibrugarh: [27.47, 94.91], silchar: [24.83, 92.78],
  patna: [25.59, 85.14], gaya: [24.79, 85.0], bhagalpur: [25.24, 86.98], muzaffarpur: [26.12, 85.39],
  raipur: [21.25, 81.63], bhilai: [21.21, 81.38], bilaspur: [22.08, 82.15],
  panaji: [15.5, 73.83], margao: [15.27, 73.96],
  ahmedabad: [23.02, 72.57], vadodara: [22.31, 73.18], surat: [21.17, 72.83], rajkot: [22.3, 70.8], gandhinagar: [23.22, 72.65],
  gurugram: [28.46, 77.03], gurgaon: [28.46, 77.03], faridabad: [28.41, 77.32], kurukshetra: [29.97, 76.88], hisar: [29.15, 75.72], sonipat: [28.99, 77.02],
  shimla: [31.1, 77.17], solan: [30.9, 77.1], dharamshala: [32.22, 76.32],
  ranchi: [23.34, 85.31], jamshedpur: [22.8, 86.2], dhanbad: [23.8, 86.43],
  bengaluru: [12.97, 77.59], bangalore: [12.97, 77.59], mysuru: [12.3, 76.64], mysore: [12.3, 76.64], mangaluru: [12.91, 74.86], mangalore: [12.91, 74.86], hubballi: [15.36, 75.12], belagavi: [15.85, 74.5],
  thiruvananthapuram: [8.52, 76.94], kochi: [9.93, 76.27], kozhikode: [11.26, 75.78], thrissur: [10.53, 76.21],
  bhopal: [23.26, 77.41], indore: [22.72, 75.86], gwalior: [26.22, 78.18], jabalpur: [23.18, 79.99],
  mumbai: [19.08, 72.88], pune: [18.52, 73.86], nagpur: [21.15, 79.09], nashik: [20.0, 73.79], aurangabad: [19.88, 75.34], "navi mumbai": [19.03, 73.03], thane: [19.22, 72.98],
  imphal: [24.82, 93.94], shillong: [25.58, 91.89], aizawl: [23.73, 92.72], kohima: [25.67, 94.11], dimapur: [25.91, 93.73],
  bhubaneswar: [20.3, 85.82], cuttack: [20.46, 85.88], rourkela: [22.26, 84.85],
  ludhiana: [30.9, 75.86], amritsar: [31.63, 74.87], jalandhar: [31.33, 75.58], patiala: [30.34, 76.39], mohali: [30.7, 76.72],
  jaipur: [26.91, 75.79], jodhpur: [26.24, 73.02], udaipur: [24.59, 73.71], kota: [25.18, 75.83], ajmer: [26.45, 74.64], bikaner: [28.02, 73.31],
  gangtok: [27.33, 88.61],
  chennai: [13.08, 80.27], coimbatore: [11.02, 76.96], madurai: [9.93, 78.12], tiruchirappalli: [10.79, 78.7], trichy: [10.79, 78.7], salem: [11.66, 78.15],
  hyderabad: [17.39, 78.49], secunderabad: [17.44, 78.5], warangal: [17.97, 79.59],
  agartala: [23.83, 91.29],
  lucknow: [26.85, 80.95], noida: [28.54, 77.39], "greater noida": [28.47, 77.5], kanpur: [26.45, 80.33], varanasi: [25.32, 82.97], prayagraj: [25.44, 81.85], allahabad: [25.44, 81.85], ghaziabad: [28.67, 77.45], agra: [27.18, 78.01],
  dehradun: [30.32, 78.03], haridwar: [29.95, 78.16], roorkee: [29.85, 77.89],
  kolkata: [22.57, 88.36], durgapur: [23.52, 87.31], siliguri: [26.73, 88.4],
  "new delhi": [28.61, 77.21], delhi: [28.66, 77.23], chandigarh: [30.73, 76.78],
  srinagar: [34.08, 74.8], jammu: [32.73, 74.86], puducherry: [11.94, 79.81], pondicherry: [11.94, 79.81],
};

export const coordsFor = (city?: string | null): [number, number] | null => (city ? CITY_COORDS[city.trim().toLowerCase()] ?? null : null);

/** Great-circle distance in km. */
export function distanceKm(a: [number, number], b: [number, number]) {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b[0] - a[0]);
  const dLng = toRad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
}
