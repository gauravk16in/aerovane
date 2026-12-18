export type Coord = [number, number];
export interface Check {
  loc: Coord;
  mile: number;
  eta: string;
  day: number;
  risk: number;
  wind: number;
  direction: number;
  rain: number;
  snow: number;
  visibility: number;
  escalation_reason: string;
  forecast: [number, number, number][];
}
export interface Route {
  id: number;
  name: string;
  miles: number;
  duration: number;
  avg: number;
  counts: number[];
  recommended: boolean;
  is_disqualified: boolean;
  checks: Check[];
  line: Coord[];
}
export interface Trip {
  origin: string;
  destination: string;
  departure: string;
  load: number;
  interval: number;
}
export const palette = ["#48b175", "#f6ca4e", "#ef8d38", "#de4647", "#3b1414"];
export const levels = ["Low", "Moderate", "High", "Severe", "No Travel"];
export const clock = (date: Date) => date.toTimeString().slice(0, 5);
export const add = (date: string, mins: number) =>
  clock(new Date(+new Date(date) + mins * 60000));
export function arrivalTime(departure: string, minutes: number) {
  const start = new Date(departure);
  const end = new Date(+start + minutes * 60000);
  const calendarDay = (date: Date) =>
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  const days = (calendarDay(end) - calendarDay(start)) / 86400000;
  return (
    clock(end) + (days === 1 ? " next day" : days > 1 ? ` (+${days}d)` : "")
  );
}
export function suggestedDeparture() {
  const date = new Date(Date.now() + 3600000);
  return new Date(+date - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
export const duration = (min: number) =>
  Math.floor(Math.round(min) / 60) + "h " + (Math.round(min) % 60) + "m";
export const direction = (n: number) =>
  ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(n / 45) % 8];
export function example(load: number): Route[] {
  const light = load <= 30000,
    heavy = load > 40000;
  return [
    "Southern (I-70 / US-6)",
    "Central (I-80 Direct)",
    "Northern (US-40)",
  ].map((name, i) => ({
    id: i + 1,
    name,
    miles: [520, 485, 538][i],
    duration: [465, 430, 490][i],
    recommended: i === 0,
    is_disqualified: i === 2 && !light,
    avg: [0.2, heavy ? 2 : 1, light ? 2 : 4][i],
    counts: [
      [455, 50, 15, 0, 0],
      [165, 195, heavy ? 75 : 125, heavy ? 50 : 0, 0],
      [213, 140, 110, light ? 75 : 0, light ? 0 : 75],
    ][i],
    checks: [],
    line: [],
  }));
}
export function baseMap(dark: boolean) {
  const token = import.meta.env.VITE_MAPBOX_TOKEN;
  return token
    ? "https://api.mapbox.com/styles/v1/mapbox/" +
        (dark ? "dark" : "light") +
        "-v11?access_token=" +
        token
    : "https://basemaps.cartocdn.com/gl/" +
        (dark ? "dark-matter" : "positron") +
        "-gl-style/style.json";
}
