import { mcpToolGroups } from "@/lib/mcp-guide";
const groups = mcpToolGroups.map(({ title, scope, tools }) => ({
  title,
  scope,
  entries: Object.entries(tools),
}));
export function McpGuide() {
  return (
    <div className="mcp-guide">
      <h3>MCP로 무엇을 할 수 있나요?</h3>
      <p>
        AI에게 평소 말하듯 부탁하면, AI가 필요한 도구를 골라 이 공간의 기록을
        조회하거나 저장합니다. 조회는 연결 시 허용한 범위에서, 변경은 기록
        권한과 항목별 수정 권한 안에서 이루어집니다.
      </p>
      <div className="mcp-examples">
        <blockquote>“방금 태동 세게 왔어. 기록해줘.”</blockquote>
        <blockquote>
          “재고 있는 5만원 이하 화이트 와인을 구입일순으로 보여줘.”
        </blockquote>
        <blockquote>
          “이 와인 두 병을 병당 35,000원에 샀어. 입고해줘.”
        </blockquote>
      </div>
      <details className="mcp-rules">
        <summary>권한과 도구 호출의 공통 규칙</summary>
        <ul>
          <li>
            가족 계정으로 OAuth 로그인하고 커피·와인·자산·집밥의 조회·기록
            권한과 태동 추가 권한을 허용합니다. 실제 도구 목록은 연결에 허용된
            권한에 따라 달라집니다.
          </li>
          <li>
            새로 생긴 권한은 기존 연결에 저절로 추가되지 않습니다. 필요한 도구가
            보이지 않으면 AI 앱에서 MONO 커넥터를 삭제하고 같은 주소로 다시
            추가해주세요. 저장한 기록은 그대로 남습니다.
          </li>
          <li>
            입고와 소비는 재고를 실제로 바꿉니다. 상품 정보 수정은 등록자 또는
            관리자 권한이 필요하고, 시음은 연결한 본인 계정으로 남습니다.
          </li>
          <li>
            변경 요청의 <code>idempotency_key</code>는 작업별 UUID입니다. 같은
            작업의 통신 재시도에는 같은 키와 같은 입력을 사용해 중복 저장을
            막습니다.
          </li>
          <li>
            <code>expected_version</code>은 최근 조회한 항목의 버전입니다. 수정
            시 유지할 기존 필드도 함께 전달합니다. 충돌하면 다시 조회한 뒤
            변경을 적용합니다.
          </li>
          <li>
            날짜는 YYYY-MM-DD, 가격은 원 단위입니다. 목록은 기본 30개, 최대
            100개이며 <code>next_cursor</code>가 있으면 다음 페이지를
            조회합니다. ID는 표시 번호가 아닌 UUID입니다.
          </li>
          <li>
            와인 사진, 원두 취향·추출 설정, 가족 초대·접근 해제·보관 처리는 MCP
            도구로 제공하지 않습니다. 웹에서 관리해주세요. AI 연결을 해제해도
            이미 저장한 가족 기록은 남습니다.
          </li>
        </ul>
        <p>
          MCP 주소는 <code>/api/mcp</code> 하나이며, 아래 이름들은 그 주소를
          통해 호출하는 도구입니다. 도구마다 별도의 REST 주소가 있는 것은
          아닙니다.
        </p>
      </details>
      <h3>
        도구별 사용 안내 ·{" "}
        {groups.reduce((n, group) => n + group.entries.length, 0)}개
      </h3>
      <p className="muted small">
        그룹을 펼친 뒤 도구를 선택하면 입력값·결과·요청 예시를 볼 수 있어요.
        모든 값을 직접 입력할 필요는 없고 AI가 도구 호출에 사용합니다.
      </p>
      <div className="mcp-tool-groups">
        {groups.map((group) => (
          <details key={group.title} className="mcp-tool-group">
            <summary>
              {group.title}
              <span>{group.entries.length}개</span>
            </summary>
            <p className="muted small">{group.scope}</p>
            {group.entries.map(([id, entry]) => (
              <details key={id} className="mcp-tool">
                <summary>
                  <strong>{entry.title}</strong>
                  <code>{id}</code>
                </summary>
                <p>{entry.description}</p>
                <dl>
                  <dt>입력</dt>
                  <dd>{entry.input}</dd>
                  <dt>결과</dt>
                  <dd>{entry.result}</dd>
                  <dt>이렇게 요청해보세요</dt>
                  <dd>“{entry.example}”</dd>
                </dl>
              </details>
            ))}
          </details>
        ))}
      </div>
    </div>
  );
}
