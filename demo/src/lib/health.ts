export type HealthLevel = {
  score: 5 | 4 | 3 | 2 | 1;
  label: string;
  unhealthy: boolean;
};

export const HEALTH_LEVELS: readonly HealthLevel[] = [
  { score: 5, label: "とても良い", unhealthy: false },
  { score: 4, label: "良い", unhealthy: false },
  { score: 3, label: "やや不調", unhealthy: true },
  { score: 2, label: "悪い", unhealthy: true },
  { score: 1, label: "とても悪い", unhealthy: true },
] as const;

export const SYMPTOM_OPTIONS: readonly string[] = [
  "頭痛・頭重感",
  "めまい・ふらつき・立ちくらみ",
  "吐き気・胃腸の不調",
  "強いだるさ・倦怠感",
  "睡眠不足・不眠・寝つきの悪さ",
  "動悸・息切れ・胸の圧迫感",
  "気分の落ち込み・不安・イライラ",
  "寒気・ほてり・手足の冷え",
  "肩こり・首こり・体のこわばり",
  "気圧・天候の変化による不調",
  "ストレス・疲労の蓄積",
  "微熱・発熱・風邪症状",
  "その他",
] as const;

export function healthScoreToLabel(score: number | null | undefined): string {
  if (score == null) return "";
  return HEALTH_LEVELS.find(level => level.score === score)?.label ?? "";
}

export function isUnhealthyScore(score: number | null | undefined): boolean {
  return typeof score === "number" && score >= 1 && score <= 3;
}

export function isHealthAlertEntry(entry: {
  health_score?: number | null;
  symptom_category?: string | null;
  symptom_detail?: string | null;
  wants_interview?: number | boolean | null;
}): boolean {
  return (
    isUnhealthyScore(entry.health_score) ||
    Boolean(entry.symptom_category?.trim()) ||
    Boolean(entry.symptom_detail?.trim()) ||
    Boolean(entry.wants_interview)
  );
}
