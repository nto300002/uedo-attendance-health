import { healthScoreToLabel, KIOSK_SYMPTOM_CHIPS, parseSymptomCategories, SYMPTOM_OPTIONS } from "./health";

export const VALID_SYMPTOMS = new Set<string>([
  "",
  ...SYMPTOM_OPTIONS,
  ...KIOSK_SYMPTOM_CHIPS.map(chip => chip.value),
]);

export function isValidDate(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}

// JST 基準で当日 ±1 日以内のみ許可（過去日・未来日の任意指定を防止）
export function isWithinJstTodayWindow(date: string): boolean {
  const jstNow = new Date(Date.now() + 9 * 60 * 60 * 1000);
  const todayUtcMs = Date.UTC(jstNow.getUTCFullYear(), jstNow.getUTCMonth(), jstNow.getUTCDate());
  const targetMs = Date.parse(`${date}T00:00:00Z`);
  return Math.abs(targetMs - todayUtcMs) <= 24 * 60 * 60 * 1000;
}

export type ParsedHealthFields = {
  healthScore: number | null;
  healthLabel: string;
  symptomCategory: string;
  symptomDetail: string;
  wantsInterview: 0 | 1;
};

export function parseHealthFields(
  body: Record<string, unknown>,
  requireScore: boolean,
): ParsedHealthFields | null {
  const rawScore = body.healthScore;
  let healthScore: number | null = null;
  if (rawScore === null || rawScore === undefined || rawScore === "") {
    if (requireScore) return null;
    healthScore = null;
  } else if (typeof rawScore === "number" && Number.isInteger(rawScore) && rawScore >= 1 && rawScore <= 5) {
    healthScore = rawScore;
  } else {
    return null;
  }

  const isUnhealthy = healthScore !== null && healthScore <= 3;
  const rawSymptomCategory = typeof body.symptomCategory === "string" ? body.symptomCategory.trim() : "";
  let symptomCategory = "";
  if (isUnhealthy && rawSymptomCategory) {
    const parts = parseSymptomCategories(rawSymptomCategory);
    if (parts.length === 0 || parts.some(part => !VALID_SYMPTOMS.has(part))) return null;
    symptomCategory = Array.from(new Set(parts)).join("、");
  }

  const symptomDetail = typeof body.symptomDetail === "string" ? body.symptomDetail.trim() : "";
  if (symptomDetail.length > 500) return null;

  const wantsInterview =
    body.wantsInterview === true ? 1 : body.wantsInterview === false || body.wantsInterview === undefined ? 0 : null;
  if (wantsInterview === null) return null;

  return {
    healthScore,
    healthLabel: healthScoreToLabel(healthScore),
    symptomCategory,
    symptomDetail,
    wantsInterview,
  };
}
