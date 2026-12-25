// 취미 / 시계 화면 설정. 기기마다 다르게 쓰는 표시 취향이라 서버가 아니라 그 기기 브라우저(localStorage)에 둔다.
// 글꼴은 iPad·Mac에 기본으로 있는 글꼴만 써서 따로 받지 않는다.
export const clockFonts = [
  {
    id: "system",
    label: "기본",
    family:
      '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Helvetica Neue", sans-serif',
  },
  {
    id: "rounded",
    label: "둥근",
    family:
      'ui-rounded, "SF Pro Rounded", -apple-system, BlinkMacSystemFont, sans-serif',
  },
  {
    id: "condensed",
    label: "좁은",
    family: '"Avenir Next Condensed", "Arial Narrow", sans-serif',
  },
  {
    id: "serif",
    label: "세리프",
    family: 'ui-serif, "New York", Georgia, serif',
  },
  {
    id: "didot",
    label: "디도",
    family: 'Didot, "Bodoni 72", "Times New Roman", serif',
  },
  {
    id: "mono",
    label: "고정폭",
    family: 'ui-monospace, "SF Mono", Menlo, monospace',
  },
  // 플립 시계 모양. 이 글꼴을 고르면 굵게·좁은 간격·가운데 줄·세로 130%가 함께 적용된다.
  {
    id: "flip",
    label: "플립",
    family:
      '"HelveticaNeue-CondensedBold", "Helvetica Neue Condensed Bold", "Arial Narrow", sans-serif',
  },
] as const;
export type ClockFont = (typeof clockFonts)[number]["id"];

export const clockWeights = [
  { value: 200, label: "얇게" },
  { value: 400, label: "보통" },
  { value: 700, label: "굵게" },
] as const;
export type ClockWeight = (typeof clockWeights)[number]["value"];

export const clockColors = [
  { value: "#f4f4f1", label: "흰색" },
  { value: "#d9d9d6", label: "밝은 회색" },
  { value: "#ece4d4", label: "웜화이트" },
  { value: "#ffb347", label: "앰버" },
  { value: "#a9c79f", label: "세이지" },
  { value: "#8fc3ec", label: "하늘" },
  { value: "#ff6b57", label: "레드" },
] as const;

export const clockSecondsModes = [
  { value: "same", label: "같은 크기" },
  { value: "small", label: "작게" },
  { value: "off", label: "숨김" },
] as const;
export type ClockSeconds = (typeof clockSecondsModes)[number]["value"];

// 숫자 사이 간격. "글꼴 그대로"는 글꼴의 글자 폭으로 칸을 잡고 가장 긴 12시대 기준으로 크기를 맞춘다.
// 나머지는 그 글꼴에서 잉크가 가장 넓은 숫자 + 간격(글자 크기 대비)으로 칸을 잡고 지금 시간이 화면을 꽉 채우게 맞춘다.
export const clockSpacings = [
  { value: "font", label: "글꼴 그대로", gap: 0 },
  { value: "tight", label: "좁게", gap: 0.05 },
  { value: "normal", label: "보통", gap: 0.12 },
  { value: "wide", label: "넓게", gap: 0.22 },
] as const;
export type ClockSpacing = (typeof clockSpacings)[number]["value"];

// 시계 위 날짜 줄 모양. 라벨은 그 모양으로 쓴 예시다.
export const clockDateFormats = [
  { value: "long", label: "12월 4일 금요일" },
  { value: "short", label: "12월 4일 (금)" },
  { value: "slashLong", label: "12/4 금요일" },
  { value: "slash", label: "12/4 (금)" },
  { value: "dot", label: "12.4 (금)" },
] as const;
export type ClockDateFormat = (typeof clockDateFormats)[number]["value"];

export function formatClockDate(d: Date, format: ClockDateFormat) {
  const m = d.getMonth() + 1;
  const day = d.getDate();
  const w = "일월화수목금토"[d.getDay()];
  switch (format) {
    case "short":
      return `${m}월 ${day}일 (${w})`;
    case "slashLong":
      return `${m}/${day} ${w}요일`;
    case "slash":
      return `${m}/${day} (${w})`;
    case "dot":
      return `${m}.${day} (${w})`;
    default:
      return `${m}월 ${day}일 ${w}요일`;
  }
}

// D-day 줄 모양. 라벨은 12일 남았을 때의 예시다. 지난 날은 +, 당일은 "오늘"·"D-DAY".
export const clockDdayFormats = [
  { value: "sign", label: "-12일" },
  { value: "dday", label: "D-12" },
  { value: "words", label: "12일 남음" },
] as const;
export type ClockDdayFormat = (typeof clockDdayFormats)[number]["value"];

// 제목과 남은 날을 한 줄에 둘지, 제목을 위에 작게 둘지.
export const clockDdayLayouts = [
  { value: "inline", label: "한 줄" },
  { value: "stack", label: "제목 위" },
] as const;
export type ClockDdayLayout = (typeof clockDdayLayouts)[number]["value"];

export const clockDdayTitleMax = 20;

// 오늘에서 목표일까지 남은 날 수(지난 날은 음수). 기기 시각의 날짜로 센다.
export function clockDdayDays(today: Date, target: string) {
  const [y, m, d] = target.split("-").map(Number);
  const from = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((Date.UTC(y, m - 1, d) - from) / 86400000);
}

export function formatClockDday(days: number, format: ClockDdayFormat) {
  const n = Math.abs(days);
  switch (format) {
    case "dday":
      return days === 0 ? "D-DAY" : `D${days > 0 ? "-" : "+"}${n}`;
    case "words":
      return days === 0 ? "오늘" : `${n}일 ${days > 0 ? "남음" : "지남"}`;
    default:
      return days === 0 ? "오늘" : `${days > 0 ? "-" : "+"}${n}일`;
  }
}

export const clockSizeRange = { min: 60, max: 100, step: 5 }; // 화면 너비를 채우는 비율 %
export const clockStretchRange = { min: 100, max: 180, step: 5 }; // 세로로 늘이는 비율 %
// 날씨 묶음 크기 비율 %. 160%면 날씨 묶음이 화면 너비(여백 제외)를 넘지 않는다.
export const clockHeadRange = { min: 70, max: 160, step: 5 };
// 왼쪽 위 D-day, 왼쪽 아래 날짜 크기 비율 %. 크게 키우면 그만큼 시계가 줄어든다.
export const clockDdayRange = { min: 70, max: 250, step: 5 };
export const clockDateRange = { min: 70, max: 250, step: 5 };

// 냉장고 전체 화면에서 손대지 않고 이만큼 지나면 시계로 돌아온다. 0은 돌아오지 않음.
export const clockBackOptions = [
  { value: 60, label: "1분" },
  { value: 180, label: "3분" },
  { value: 300, label: "5분" },
  { value: 0, label: "안 함" },
] as const;

export type ClockSettings = {
  font: ClockFont;
  weight: ClockWeight;
  digit: string; // 시계 숫자 색 #rrggbb
  info: string; // D-day·날짜·날씨 색 #rrggbb
  seconds: ClockSeconds;
  dateFormat: ClockDateFormat;
  dateShow: boolean; // 왼쪽 아래 날짜
  dateSize: number; // 날짜 크기 %
  ddayShow: boolean; // 왼쪽 위 D-day(제목·날짜가 있을 때만)
  ddayTitle: string;
  ddayDate: string; // 목표일 YYYY-MM-DD, 빈 문자열이면 없음
  ddayFormat: ClockDdayFormat;
  ddayLayout: ClockDdayLayout;
  ddaySize: number; // D-day 크기 %
  spacing: ClockSpacing;
  size: number;
  stretch: number;
  headSize: number; // 날씨 묶음 크기 %
  fridgeBack: number; // 냉장고에서 시계로 돌아오기까지 초(0이면 안 함)
  centerLine: boolean; // 숫자 가운데 가로줄(플립 시계 느낌)
  padHour: boolean; // 1~9시 앞에 0
};

export const defaultClockSettings: ClockSettings = {
  font: "system",
  weight: 200,
  digit: "#f4f4f1",
  info: "#f4f4f1",
  seconds: "same",
  dateFormat: "long",
  dateShow: true,
  dateSize: 100,
  ddayShow: true,
  ddayTitle: "",
  ddayDate: "",
  ddayFormat: "sign",
  ddayLayout: "inline",
  ddaySize: 100,
  spacing: "font",
  size: 100,
  stretch: 100,
  headSize: 100,
  fridgeBack: 180,
  centerLine: false,
  padHour: false,
};

// 글꼴을 고를 때 함께 바꾸는 모양. 플립만 자기 모양이 있고 나머지는 기본 모양으로 돌아간다.
type ClockLook = Pick<
  ClockSettings,
  "weight" | "spacing" | "centerLine" | "stretch"
>;
export function clockFontLook(id: ClockFont): Partial<ClockLook> {
  if (id === "flip")
    return { weight: 700, spacing: "tight", centerLine: true, stretch: 130 };
  return { spacing: "font", centerLine: false, stretch: 100 };
}

export const clockFontFamily = (id: ClockFont) =>
  clockFonts.find((f) => f.id === id)?.family ?? clockFonts[0].family;

export const clockSpacingGap = (value: ClockSpacing) =>
  clockSpacings.find((s) => s.value === value)?.gap ?? clockSpacings[0].gap;

const hex = /^#[0-9a-f]{6}$/i;

// 달력에 있는 날짜만 받는다(2026-02-30 같은 값은 버린다).
function isDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return false;
  const [y, m, d] = value.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return (
    t.getUTCFullYear() === y &&
    t.getUTCMonth() === m - 1 &&
    t.getUTCDate() === d
  );
}

function inRange(
  value: unknown,
  range: { min: number; max: number; step: number },
  fallback: number,
) {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  const stepped = Math.round(value / range.step) * range.step;
  return Math.min(range.max, Math.max(range.min, stepped));
}

// 저장값이 깨졌거나 예전 형식이어도 항목별로 기본값을 채운다.
export function parseClockSettings(raw: string | null): ClockSettings {
  let v: Partial<Record<keyof ClockSettings, unknown>> = {};
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === "object") v = parsed;
  } catch {}
  const d = defaultClockSettings;
  return {
    font: clockFonts.some((f) => f.id === v.font)
      ? (v.font as ClockFont)
      : d.font,
    weight: clockWeights.some((w) => w.value === v.weight)
      ? (v.weight as ClockWeight)
      : d.weight,
    digit: typeof v.digit === "string" && hex.test(v.digit) ? v.digit : d.digit,
    info: typeof v.info === "string" && hex.test(v.info) ? v.info : d.info,
    seconds: clockSecondsModes.some((m) => m.value === v.seconds)
      ? (v.seconds as ClockSeconds)
      : d.seconds,
    dateFormat: clockDateFormats.some((f) => f.value === v.dateFormat)
      ? (v.dateFormat as ClockDateFormat)
      : d.dateFormat,
    dateShow: typeof v.dateShow === "boolean" ? v.dateShow : d.dateShow,
    dateSize: inRange(v.dateSize, clockDateRange, d.dateSize),
    ddayShow: typeof v.ddayShow === "boolean" ? v.ddayShow : d.ddayShow,
    ddayTitle:
      typeof v.ddayTitle === "string"
        ? v.ddayTitle.slice(0, clockDdayTitleMax)
        : d.ddayTitle,
    ddayDate: isDate(v.ddayDate) ? v.ddayDate : d.ddayDate,
    ddayFormat: clockDdayFormats.some((f) => f.value === v.ddayFormat)
      ? (v.ddayFormat as ClockDdayFormat)
      : d.ddayFormat,
    ddayLayout: clockDdayLayouts.some((l) => l.value === v.ddayLayout)
      ? (v.ddayLayout as ClockDdayLayout)
      : d.ddayLayout,
    ddaySize: inRange(v.ddaySize, clockDdayRange, d.ddaySize),
    spacing: clockSpacings.some((s) => s.value === v.spacing)
      ? (v.spacing as ClockSpacing)
      : d.spacing,
    size: inRange(v.size, clockSizeRange, d.size),
    stretch: inRange(v.stretch, clockStretchRange, d.stretch),
    headSize: inRange(v.headSize, clockHeadRange, d.headSize),
    fridgeBack: clockBackOptions.some((o) => o.value === v.fridgeBack)
      ? (v.fridgeBack as number)
      : d.fridgeBack,
    centerLine: typeof v.centerLine === "boolean" ? v.centerLine : d.centerLine,
    padHour: typeof v.padHour === "boolean" ? v.padHour : d.padHour,
  };
}
