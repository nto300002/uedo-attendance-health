import { env } from "cloudflare:workers";
import { NextRequest, NextResponse } from "next/server";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { database, getCurrentUser, isManager } from "@/app/server";
import type { DailyWeather } from "@/lib/weather";

export const dynamic = "force-dynamic";

// デフォルト地点: 長野県松本市（上土・野溝エリア）
const DEFAULT_LAT = 36.238;
const DEFAULT_LON = 137.972;
const FORECAST_TTL_MS = 3 * 60 * 60 * 1000;

const pad = (n: number) => String(n).padStart(2, "0");
const formatDateKey = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

function jstTodayDate(): Date {
  const jst = new Date(Date.now() + 9 * 60 * 60 * 1000);
  return new Date(Date.UTC(jst.getUTCFullYear(), jst.getUTCMonth(), jst.getUTCDate()));
}

function addDaysUtc(base: Date, days: number): Date {
  return new Date(base.getTime() + days * 24 * 60 * 60 * 1000);
}

function utcDateKey(d: Date): string {
  return formatDateKey(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

type WeatherRow = {
  date: string;
  weather_code: number;
  temp_max: number | null;
  temp_min: number | null;
  pressure_hpa: number | null;
  fetched_at: string;
};

type OpenMeteoResponse = {
  daily?: {
    time?: string[];
    weather_code?: (number | null)[];
    temperature_2m_max?: (number | null)[];
    temperature_2m_min?: (number | null)[];
    pressure_msl_mean?: (number | null)[];
  };
};

async function fetchOpenMeteo(
  baseUrl: string,
  lat: number,
  lon: number,
  startDate: string,
  endDate: string,
): Promise<OpenMeteoResponse> {
  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    daily: "weather_code,temperature_2m_max,temperature_2m_min,pressure_msl_mean",
    timezone: "Asia/Tokyo",
    start_date: startDate,
    end_date: endDate,
  });
  const res = await fetch(`${baseUrl}?${params.toString()}`);
  if (!res.ok) throw new Error(`Open-Meteo error: ${res.status}`);
  return (await res.json()) as OpenMeteoResponse;
}

export async function GET(request: NextRequest) {
  const identity = await getChatGPTUser();
  if (!identity) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  const me = await getCurrentUser(identity);
  if (!isManager(me)) return NextResponse.json({ error: "権限がありません" }, { status: 403 });

  const month = request.nextUrl.searchParams.get("month") ?? "";
  if (!/^\d{4}-\d{2}$/.test(month)) {
    return NextResponse.json({ error: "月の指定が不正です" }, { status: 400 });
  }

  const [y, m] = month.split("-").map(Number);
  const prevDay = new Date(Date.UTC(y, m - 1, 0));
  const monthEnd = new Date(Date.UTC(y, m, 0));
  const today = jstTodayDate();
  const maxForecast = addDaysUtc(today, 15);
  const minForecastPast = addDaysUtc(today, -85);

  if (prevDay > maxForecast) {
    return NextResponse.json({ month, items: {} });
  }

  const effectiveEnd = monthEnd > maxForecast ? maxForecast : monthEnd;
  const startStr = utcDateKey(prevDay);
  const endStr = utcDateKey(effectiveEnd);
  const todayStr = utcDateKey(today);

  const db = database();
  const cachedRes = await db
    .prepare(
      "SELECT date, weather_code, temp_max, temp_min, pressure_hpa, fetched_at FROM weather_daily WHERE date >= ? AND date <= ? ORDER BY date ASC",
    )
    .bind(startStr, endStr)
    .all<WeatherRow>();

  const cachedMap = new Map<string, WeatherRow>();
  for (const row of cachedRes.results) cachedMap.set(row.date, row);

  const expectedDays = Math.round((effectiveEnd.getTime() - prevDay.getTime()) / (24 * 60 * 60 * 1000)) + 1;
  const nowMs = Date.now();
  let needsRefresh = cachedMap.size < expectedDays;
  if (!needsRefresh) {
    for (const row of cachedMap.values()) {
      if (row.date >= todayStr) {
        const fetchedMs = Date.parse(row.fetched_at);
        if (!Number.isFinite(fetchedMs) || nowMs - fetchedMs >= FORECAST_TTL_MS) {
          needsRefresh = true;
          break;
        }
      }
    }
  }

  if (needsRefresh) {
    const envWithCoords = env as { WEATHER_LAT?: string; WEATHER_LON?: string };
    const lat = Number(envWithCoords.WEATHER_LAT) || DEFAULT_LAT;
    const lon = Number(envWithCoords.WEATHER_LON) || DEFAULT_LON;
    const useArchive = effectiveEnd < minForecastPast;
    const baseUrl = useArchive
      ? "https://archive-api.open-meteo.com/v1/archive"
      : "https://api.open-meteo.com/v1/forecast";

    try {
      const json = await fetchOpenMeteo(baseUrl, lat, lon, startStr, endStr);
      const times = json.daily?.time ?? [];
      const codes = json.daily?.weather_code ?? [];
      const tmax = json.daily?.temperature_2m_max ?? [];
      const tmin = json.daily?.temperature_2m_min ?? [];
      const press = json.daily?.pressure_msl_mean ?? [];
      const nowIso = new Date().toISOString();

      const statements: D1PreparedStatement[] = [];
      for (let i = 0; i < times.length; i++) {
        const d = times[i];
        const code = codes[i];
        if (!d || code == null) continue;
        const tempMax = tmax[i] != null ? Math.round(tmax[i]! * 10) / 10 : null;
        const tempMin = tmin[i] != null ? Math.round(tmin[i]! * 10) / 10 : null;
        const pressureHpa = press[i] != null ? Math.round(press[i]!) : null;
        const nextRow: WeatherRow = {
          date: d,
          weather_code: code,
          temp_max: tempMax,
          temp_min: tempMin,
          pressure_hpa: pressureHpa,
          fetched_at: nowIso,
        };
        cachedMap.set(d, nextRow);
        statements.push(
          db
            .prepare(
              `INSERT INTO weather_daily (date, weather_code, temp_max, temp_min, pressure_hpa, fetched_at)
               VALUES (?, ?, ?, ?, ?, ?)
               ON CONFLICT(date) DO UPDATE SET
                 weather_code = excluded.weather_code,
                 temp_max = excluded.temp_max,
                 temp_min = excluded.temp_min,
                 pressure_hpa = excluded.pressure_hpa,
                 fetched_at = excluded.fetched_at`,
            )
            .bind(d, code, tempMax, tempMin, pressureHpa, nowIso),
        );
      }
      if (statements.length > 0) {
        await db.batch(statements);
      }
    } catch {
      // 外部 API 一時障害時は既存キャッシュをそのまま返す
    }
  }

  const sortedDates = [...cachedMap.keys()].sort();
  const items: Record<string, DailyWeather> = {};
  for (let i = 0; i < sortedDates.length; i++) {
    const d = sortedDates[i];
    const row = cachedMap.get(d)!;
    if (!d.startsWith(`${month}-`)) continue;
    const prevDate = sortedDates[i - 1];
    const prevRow = prevDate ? cachedMap.get(prevDate) : undefined;
    const diff =
      row.pressure_hpa != null && prevRow?.pressure_hpa != null
        ? row.pressure_hpa - prevRow.pressure_hpa
        : null;
    items[d] = {
      date: d,
      weatherCode: row.weather_code,
      tempMax: row.temp_max,
      tempMin: row.temp_min,
      pressureHpa: row.pressure_hpa,
      pressureDiffHpa: diff,
    };
  }

  return NextResponse.json({ month, items });
}
