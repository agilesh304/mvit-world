import type { WeatherKind } from '../core/weather/forecast';

/** The sign beside the clock */
export const WEATHER_ICON: Record<WeatherKind, string> = { clear: '☀️', partly: '⛅', cloudy: '☁️', fog: '🌫️', drizzle: '🌦️', rain: '🌧️', storm: '⛈️' };
