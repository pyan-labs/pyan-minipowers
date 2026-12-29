# AGENTS.md

**pyan-minipowers**는 Claude/Codex 플러그인 마켓플레이스 저장소다. 주된 작업은 `packages/<plugin>/skills/`의 skill을 새로 만들거나 고치는 것이다. 명령은 루트 `package.json` scripts를 본다.

`packages/db-first`는 skill 없이 MS SQL용 MCP 서버(`mcp-db-fetcher`)만 배포하는 별도 플러그인이다. 아래 "핵심 명제"와 "skill 작성 방향"은 minipowers에만 적용한다. 빌드하려면 먼저 `pnpm install`이 필요하고, 고친 뒤에는 `pnpm run dist`와 `pnpm test`를 차례로 돌린다(플러그인 테스트가 `dist/`를 실행한다).

## 플러그인의 핵심 명제

`packages/minipowers`는 코드 변경 한 건을 네 skill이 차례로 맡는다. 각 skill은 산출물을 `docs/minipowers/<stem>/`에 남긴다.

| skill | 산출물 |
|---|---|
| `spec-design` | `spec.md`, `todo.md`, feature 브랜치. 초안은 메인 체크아웃에 커밋하지 않은 채 쓰고, 승인 때 메인 체크아웃을 그 브랜치로 옮긴 뒤 todo를 spec 폴더의 `todo.md`로 옮겨(문장 입력이면 만들어) 승인본과 함께 하나로 커밋한다 |
| `spec-implement` | 슬라이스별 커밋, `progress.md`. spec 결함으로 멈추면 후속 todo. `--triage`로 부르면 `findings.md`의 "사용자 판정" 절과 `findings-todo.md` |
| `spec-review` | `findings.md` |
| `spec-digest` | `digest.md`, `docs/minipowers/index.md`. ready to merge이면 승인받아 기반 브랜치에 병합하고 feature 브랜치를 지운다 |

**각 skill은 대화 context를 이어받지 않고, 앞 단계들의 산출물만 받아 독립적으로 진행할 수 있어야 한다.** 이것이 이 플러그인의 핵심이다. 앞 단계와 같은 세션이 아니어도, 다른 모델이어도 같게 동작해야 한다.

- 뒤 단계가 필요로 하는 정보는 앞 단계의 산출물에 적혀 있어야 한다. 대화에서만 합의한 내용은 입력이 아니다.
- 산출물의 절 제목과 줄 형식은 다음 단계가 읽는 계약이다. 형식을 바꾸면 그것을 읽는 skill을 함께 바꾼다.
- 뒤 단계는 앞 단계들의 산출물을 쌓아서 받는다. 예를 들어 `spec-review`는 `spec.md`, `progress.md`, 구현 커밋의 diff를 함께 읽는다.
- 승인된 `spec.md`는 고치지 않는다. 바꿀 것이 생기면 새 todo로 새 사이클을 돈다.

**모든 skill은 아래 폴더 구조를 기본으로 하고, 이 구조 안에서 작동한다는 암묵적 합의 위에서 진행한다.** 앞 단계의 산출물을 어디서 찾고 자기 산출물을 어디에 남길지는 대화가 아니라 이 구조가 정한다. 

```
docs/minipowers/
├── index.md                          spec-digest가 매번 다시 생성하는 누적 목록
├── todo/<이름>.md                    사용자가 쓰는 todo. 형식은 자유. spec-design의 입력. spec 결함으로 멈춘 사이클의 todo는 spec-implement가 쓴다("중단 todo" 절)
└── <stem>/                           작업 하나 = 폴더 하나
    ├── todo.md                       이 사이클의 원 요구. spec-design이 승인 때 todo 파일을 옮겨 오거나 요구 문장으로 만든다
    ├── spec.md                       spec-design이 쓴다. "원 요구"가 todo.md를 링크한다. 승인 뒤에는 고치지 않는다. 바꿀 것이 생기면 새 todo로 새 사이클을 돈다
    ├── progress.md                   spec-implement가 쓴다
    ├── findings.md                   spec-review가 쓴다. "사용자 판정" 절만 spec-implement 판정 모드가 쓴다. spec-implement 수정 모드가 읽는다
    ├── findings-todo.md              다음으로 미룬 finding. 있을 때만. spec-implement 판정 모드가 쓴다
    └── digest.md                     spec-digest가 쓴다

.minipowers/<stem>/work/              subagent에게 넘기는 brief · report · diff 패키지. 일회용
.worktrees/<stem>-slice-N             orchestrator가 슬라이스마다 만드는 격리 작업 공간. 병합 뒤 지운다
```

## skill 작성 방향

- **같은 입력이면 같은 종류의 산출물.** 산출물의 종류·개수가 모델 판단이나 숫자 상한으로 갈리지 않게 한다. 분기는 파일 존재·도구 존재·파일 내용처럼 관찰 가능한 조건만 쓴다.
- **방향을 주고 세부는 모델에 맡긴다.** 목적·정지 조건·산출물 형태를 분명히 하고, 모델이 알아서 할 절차를 길게 늘어놓지 않는다.
- 여러 skill이 공유하는 규약은 플러그인의 `_shared/` 같은 한 곳에 두고 참조한다.

## 배포 규칙

- **Claude, Codex, Antigravity 세 환경에서 동작해야 한다.** skill은 공용이고 매니페스트만 따로다(`.claude-plugin/`, `.codex-plugin/`, `.antigravity-plugin/`, `.agents/plugins/`). 새 skill이나 플러그인을 추가하면 매니페스트 등록을 함께 맞춘다.
- **`dist/`는 배포물이다.** 손으로 고치지 말고 `pnpm run dist`로 다시 만들어 소스 변경과 함께 커밋한다.
- 변경을 배포할 때는 `pnpm run version:bump <plugin> <level>`로 해당 플러그인 버전을 올린다.
