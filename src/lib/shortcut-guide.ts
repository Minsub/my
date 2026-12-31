// 설정 화면의 Siri 단축어 안내. 단축어 API(/api/shortcuts/*)를 추가하면 여기에도 한 항목을 더한다.
export type ShortcutGuideEntry = {
  id: string;
  title: string;
  description: string;
  path: string;
  // 단축어 이름(= Siri 호출어)마다 JSON 본문에 넣을 값.
  key: string;
  values: { name: string; value: string }[];
  reply: string;
  note: string;
};
export const shortcutGuide: ShortcutGuideEntry[] = [
  {
    id: "movement",
    title: "꼬미 태동 기록",
    description:
      "실행한 시각으로 태동 한 건을 내 이름으로 남깁니다. 강도마다 단축어를 하나씩 만들면 한마디로 기록할 수 있어요.",
    path: "/api/shortcuts/movement",
    key: "level",
    values: [
      { name: "태동 상", value: "상" },
      { name: "태동 중", value: "중" },
      { name: "태동 하", value: "하" },
    ],
    reply: "태동 상, 기록했어요. 오늘 3번째예요.",
    note: "실행할 때마다 새로 기록합니다. 잘못 남긴 기록은 꼬미 > 임신 기록에서 고치거나 지워주세요.",
  },
];
