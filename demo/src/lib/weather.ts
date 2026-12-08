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

// 長野県松本市（上土・野溝エリア）
const DEFAULT_LAT = 36.238;
const DEFAULT_LON = 137.972;
const CACHE_TTL_MS = 3 * 60 * 60 * 1000;

const pad = (n: number) => String(n).padStart(2, "0");
const dateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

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

type OpenMeteoDailyResponse = {
  daily?: {
    time?: string[];
    weather_code?: (number | null)[];
    temperature_2m_max?: (number | null)[];
    temperature_2m_min?: (number | null)[];
    pressure_msl_mean?: (number | null)[];
  };
};

async function fetchRange(baseUrl: string, startDate: string, endDate: string): Promise<OpenMeteoDailyResponse> {
  const params = new URLSearchParams({
    latitude: String(DEFAULT_LAT),
    longitude: String(DEFAULT_LON),
    daily: "weather_code,temperature_2m_max,temperature_2m_min,pressure_msl_mean",
    timezone: "Asia/Tokyo",
    start_date: startDate,
    end_date: endDate,
  });
  const res = await fetch(`${baseUrl}?${params.toString()}`);
  if (!res.ok) throw new Error(`Weather API error: ${res.status}`);
  return (await res.json()) as OpenMeteoDailyResponse;
}

export async function fetchMonthWeather(monthKey: string): Promise<Record<string, DailyWeather>> {
  const cacheKey = `asobe_demo_weather_v1_${monthKey}`;
  try {
    const cachedRaw = sessionStorage.getItem(cacheKey);
    if (cachedRaw) {
      const cached = JSON.parse(cachedRaw) as { fetchedAt: number; data: Record<string, DailyWeather> };
      if (Date.now() - cached.fetchedAt < CACHE_TTL_MS && cached.data) {
        return cached.data;
      }
    }
  } catch {
    // ignore storage errors
  }

  const [y, m] = monthKey.split("-").map(Number);
  if (!y || !m) return {};

  // 前日比を1日分計算するため、月初の前日から取得
  const prevDay = new Date(y, m - 1, 0);
  const monthEnd = new Date(y, m, 0);
  const today = new Date();
  const maxForecast = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 15);
  const minForecastPast = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 85);

  // 16日以上先の未来のみの月はデータなし
  if (prevDay > maxForecast) return {};

  const effectiveEnd = monthEnd > maxForecast ? maxForecast : monthEnd;
  const startStr = dateKey(prevDay);
  const endStr = dateKey(effectiveEnd);

  try {
    const useArchive = effectiveEnd < minForecastPast;
    const baseUrl = useArchive
      ? "https://archive-api.open-meteo.com/v1/archive"
      : "https://api.open-meteo.com/v1/forecast";
    const json = await fetchRange(baseUrl, startStr, endStr);
    const times = json.daily?.time ?? [];
    const codes = json.daily?.weather_code ?? [];
    const tmax = json.daily?.temperature_2m_max ?? [];
    const tmin = json.daily?.temperature_2m_min ?? [];
    const press = json.daily?.pressure_msl_mean ?? [];

    const result: Record<string, DailyWeather> = {};
    for (let i = 0; i < times.length; i++) {
      const d = times[i];
      const code = codes[i];
      if (!d || code == null) continue;
      const p = press[i] != null ? Math.round(press[i]!) : null;
      const prevP = i > 0 && press[i - 1] != null ? Math.round(press[i - 1]!) : null;
      const diff = p != null && prevP != null ? p - prevP : null;
      if (d.startsWith(`${monthKey}-`)) {
        result[d] = {
          date: d,
          weatherCode: code,
          tempMax: tmax[i] != null ? Math.round(tmax[i]! * 10) / 10 : null,
          tempMin: tmin[i] != null ? Math.round(tmin[i]! * 10) / 10 : null,
          pressureHpa: p,
          pressureDiffHpa: diff,
        };
      }
    }

    try {
      sessionStorage.setItem(cacheKey, JSON.stringify({ fetchedAt: Date.now(), data: result }));
    } catch {
      // ignore storage errors
    }
    return result;
  } catch {
    return {};
  }
}
