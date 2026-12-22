/** Real past disasters. Names, places and dates only; all weather values come from ERA5 at request time. */
export const REPLAY_EVENTS = [
  { id: "amphan", name: "Cyclone Amphan", place: "Kolkata, India", lat: 22.57, lon: 88.36, start: "2020-05-19", end: "2020-05-22", from: "2020-05-19T18:30:00Z", what: "Severe cyclone landfall near Kolkata on 20 May 2020" },
  { id: "kerala", name: "Kerala floods", place: "Idukki, India", lat: 9.85, lon: 76.97, start: "2018-08-13", end: "2018-08-18", from: "2018-08-14T18:30:00Z", what: "Extreme monsoon rain and dam releases in August 2018" },
  { id: "uk-heat", name: "UK record heat", place: "Coningsby, United Kingdom", lat: 53.1, lon: -0.17, start: "2022-07-17", end: "2022-07-21", from: "2022-07-17T23:00:00Z", what: "The first 40°C day measured in the UK, 19 July 2022" },
  { id: "texas", name: "Texas deep freeze", place: "Dallas, United States", lat: 32.78, lon: -96.8, start: "2021-02-13", end: "2021-02-18", from: "2021-02-14T06:00:00Z", what: "Arctic outbreak and grid failure in February 2021" },
] as const;
