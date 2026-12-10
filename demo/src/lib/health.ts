export type HealthLevel = {
  score: 5 | 4 | 3 | 2 | 1;
  label: string;
  hiraganaLabel: string;
  unhealthy: boolean;
};

export const HEALTH_LEVELS: readonly HealthLevel[] = [
  { score: 5, label: "とても良い", hiraganaLabel: "とてもよい", unhealthy: false },
  { score: 4, label: "良い", hiraganaLabel: "よい", unhealthy: false },
  { score: 3, label: "やや不調", hiraganaLabel: "ややふちょう", unhealthy: true },
  { score: 2, label: "悪い", hiraganaLabel: "わるい", unhealthy: true },
  { score: 1, label: "とても悪い", hiraganaLabel: "とてもわるい", unhealthy: true },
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

export const SYMPTOM_HIRAGANA_LABELS: Record<string, string> = {
  "頭痛・頭重感": "ずつう・あたまのおもさ",
  "めまい・ふらつき・立ちくらみ": "めまい・ふらつき・たちくらみ",
  "吐き気・胃腸の不調": "はきけ・いちょうのふちょう",
  "強いだるさ・倦怠感": "つよいだるさ・けんたいかん",
  "睡眠不足・不眠・寝つきの悪さ": "すいみんぶそく・ふみん・ねつきのわるさ",
  "動悸・息切れ・胸の圧迫感": "どうき・いきぎれ・むねのあっぱくかん",
  "気分の落ち込み・不安・イライラ": "きぶんのおちこみ・ふあん・イライラ",
  "寒気・ほてり・手足の冷え": "さむけ・ほてり・てあしのひえ",
  "肩こり・首こり・体のこわばり": "かたこり・くびこり・からだのこわばり",
  "気圧・天候の変化による不調": "きあつ・てんこうのへんかによるふちょう",
  "ストレス・疲労の蓄積": "ストレス・ひろうのちくせき",
  "微熱・発熱・風邪症状": "びねつ・はつねつ・かぜしょうじょう",
  "その他": "そのた",
};

export type SymptomChip = {
  value: string;
  label: string;
  hiraganaLabel: string;
};

export const KIOSK_SYMPTOM_CHIPS: readonly SymptomChip[] = [
  { value: "寝不足", label: "寝不足", hiraganaLabel: "ねぶそく" },
  { value: "頭痛", label: "頭痛", hiraganaLabel: "ずつう" },
  { value: "腹痛・胃腸", label: "腹痛・胃腸", hiraganaLabel: "ふくつう・いちょう" },
  { value: "だるさ", label: "だるさ", hiraganaLabel: "だるさ" },
  { value: "めまい", label: "めまい", hiraganaLabel: "めまい" },
  { value: "気圧・天気", label: "気圧・天気", hiraganaLabel: "きあつ・てんき" },
  { value: "気分・不安", label: "気分・不安", hiraganaLabel: "きぶん・ふあん" },
  { value: "風邪・発熱", label: "風邪・発熱", hiraganaLabel: "かぜ・はつねつ" },
  { value: "その他", label: "その他", hiraganaLabel: "そのた" },
] as const;

export function parseSymptomCategories(raw: string): string[] {
  return raw
    .split("、")
    .map(s => s.trim())
    .filter(Boolean);
}

export function toggleSymptomCategory(raw: string, item: string): string {
  const current = parseSymptomCategories(raw);
  const exists = current.includes(item);
  const next = exists ? current.filter(s => s !== item) : [...current, item];
  return next.join("、");
}

export function symptomOptionLabel(option: string, hiraganaMode = false): string {
  if (!hiraganaMode) return option;
  return SYMPTOM_HIRAGANA_LABELS[option] ?? option;
}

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
