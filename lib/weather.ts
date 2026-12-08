export type DailyWeather = {
  date: string;
  weatherCode: number;
  tempMax: number | null;
  tempMin: number | null;
  pressureHpa: number | null;
  pressureDiffHpa: number | null;
};

export type WeatherKind = "sun" | "cloud-sun" | "cloud" | "fog" | "rain" | "snow" | "thunder";

export type WeatherMeta = {
  label: string;
  kind: WeatherKind;
  color: string;
};

export type PressureLevel = "danger" | "warn" | "normal";

export function weatherMeta(code: number): WeatherMeta {
  if (code === 0) return { label: "晴れ", kind: "sun", color: "#e5951a" };
  if (code === 1 || code === 2) return { label: "晴れ時々くもり", kind: "cloud-sun", color: "#d98a2b" };
  if (code === 3) return { label: "くもり", kind: "cloud", color: "#768996" };
  if (code === 45 || code === 48) return { label: "霧", kind: "fog", color: "#8a99a6" };
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
    return { label: "雨", kind: "rain", color: "#3b82c4" };
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return { label: "雪", kind: "snow", color: "#5ca9d6" };
  }
  if (code >= 95 && code <= 99) return { label: "雷雨", kind: "thunder", color: "#c97a16" };
  return { label: "くもり", kind: "cloud", color: "#768996" };
}

export function getPressureAlert(
  pressureHpa: number | null,
  diffHpa: number | null,
): { level: PressureLevel; label: string } {
  if ((diffHpa != null && diffHpa <= -6) || (pressureHpa != null && pressureHpa <= 1005)) {
    return { level: "danger", label: "低気圧注意" };
  }
  if ((diffHpa != null && diffHpa <= -3) || (pressureHpa != null && pressureHpa <= 1010)) {
    return { level: "warn", label: "やや低下" };
  }
  return { level: "normal", label: "安定" };
}
