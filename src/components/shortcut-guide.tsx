"use client";
import { useSyncExternalStore } from "react";
import { shortcutGuide } from "@/lib/shortcut-guide";
import { CopyField } from "./copy-field";
const subscribe = () => () => {};
const getOrigin = () => window.location.origin;
const getServerOrigin = () => "";
// MCP 안내(mcp-guide.tsx)와 같은 모양을 쓴다.
export function ShortcutGuide({
  onError,
}: {
  onError: (message: string) => void;
}) {
  const origin = useSyncExternalStore(subscribe, getOrigin, getServerOrigin);
  return (
    <div className="mcp-guide">
      <h3>Siri로 무엇을 할 수 있나요?</h3>
      <p>
        iPhone 단축어 앱에 한 번 만들어 두면, 앱을 열지 않고 말로 기록하고
        결과를 음성으로 들을 수 있어요. 단축어 이름이 곧 Siri를 부르는 말입니다.
      </p>
      <div className="mcp-examples">
        {shortcutGuide.flatMap((entry) =>
          entry.values.map((v) => (
            <blockquote key={`${entry.id}:${v.value}`}>
              “시리야, {v.name}”
            </blockquote>
          )),
        )}
      </div>
      <h3>사용할 수 있는 기능 · {shortcutGuide.length}개</h3>
      <div className="mcp-tool-groups">
        {shortcutGuide.map((entry) => (
          <details
            key={entry.id}
            className="mcp-tool-group shortcut-feature"
            open
          >
            <summary>{entry.title}</summary>
            <p>{entry.description}</p>
            <CopyField
              label="URL"
              value={`${origin}${entry.path}`}
              onError={onError}
            />
            <dl>
              <dt>단축어 이름과 본문 값</dt>
              {entry.values.map((v) => (
                <dd key={v.value}>
                  {v.name} → <code>{entry.key}</code> = <code>{v.value}</code>
                </dd>
              ))}
              <dt>Siri의 대답</dt>
              <dd>“{entry.reply}”</dd>
              <dt>참고</dt>
              <dd>{entry.note}</dd>
            </dl>
          </details>
        ))}
      </div>
      <details className="mcp-rules">
        <summary>단축어 만드는 방법</summary>
        <ol>
          <li>
            위의 <strong>토큰 만들기</strong>를 누르고 Authorization 헤더 값을
            복사합니다. 값은 한 번만 보이며, 토큰 하나를 여러 단축어에 같이 쓸
            수 있습니다.
          </li>
          <li>
            iPhone의 단축어 앱에서 <strong>+</strong>를 눌러 새 단축어를 만들고,
            이름을 기능 안내에 적힌 단축어 이름으로 바꿉니다.
          </li>
          <li>
            <strong>URL 콘텐츠 가져오기</strong> 동작을 추가하고 URL에 기능의
            주소를 붙여넣습니다.
          </li>
          <li>
            동작의 <strong>더 보기</strong>를 펼쳐 방법을 <code>POST</code>로
            바꾸고, 헤더에 키 <code>Authorization</code>과 복사한 값(
            <code>Bearer</code>까지 전부)을 넣습니다.
          </li>
          <li>
            본문 요청을 <code>JSON</code>으로 두고 텍스트 항목을 추가해 기능
            안내의 키와 값을 넣습니다.
          </li>
          <li>
            <strong>텍스트 말하기</strong> 동작을 추가하고 앞 동작의 결과(URL
            콘텐츠)를 넣습니다.
          </li>
          <li>
            실행 버튼으로 먼저 시험합니다. 연결을 허용할지 물으면 허용해주세요.
            잘 되면 복제해 이름과 값만 바꿉니다.
          </li>
        </ol>
      </details>
      <details className="mcp-rules">
        <summary>잘 안 될 때와 토큰 관리</summary>
        <ul>
          <li>
            <strong>“토큰이 맞지 않아요”</strong>: 헤더 값 앞에{" "}
            <code>Bearer</code>와 한 칸이 있는지, 끝까지 복사됐는지 확인합니다.
            해제한 토큰이면 새로 만들어 바꿔 넣습니다.
          </li>
          <li>
            <strong>“올바른 JSON 요청이 필요합니다”</strong>: 본문 요청이
            JSON인지 확인합니다.
          </li>
          <li>
            <strong>Siri가 이름을 못 알아들을 때</strong>: 단축어 이름만 부르기
            쉬운 말로 바꿉니다. 본문 값은 그대로 둡니다.
          </li>
          <li>
            토큰은 단축어 안에 그대로 저장됩니다. 단축어를 공유했거나 휴대폰을
            잃어버렸으면 여기서 토큰을 해제하세요. 이미 남긴 기록은 그대로
            남습니다.
          </li>
        </ul>
      </details>
    </div>
  );
}
