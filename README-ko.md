# pyan-minipowers

[English](README.md) | 한국어

**설계도를 먼저 정하고, AI가 짠 코드는 그 설계도를 따르게 한다.**

Claude Code, Codex, Antigravity(`agy`)에서 쓰는 플러그인 마켓플레이스입니다. 두 플러그인은 서로 독립적이라 필요한 것만 설치하면 됩니다.

| 플러그인 | 하는 일 | 구성 |
| --- | --- | --- |
| **minipowers** | 코드 변경 한 건을 설계 → 구현 → 리뷰 → 기록으로 진행합니다. 위의 설계도는 사람이 승인한 spec 파일입니다 | skill 4개 |
| **[db-first](#db-first)** | MS SQL의 스키마와 데이터를 조회하고 SQL을 실행합니다 | MCP 서버 `db-fetcher` |

[설치 방법](#-설치-최초-1회)은 아래에 있습니다. "개발 배경"부터 "작업 폴더 흐름"까지는 minipowers 설명입니다.

## 개발 배경

superpowers를 잘 써 왔습니다. 그런데 최근 LLM이 크게 좋아지면서, 이제는 skill이 모델을 돕기보다 제약한다고 판단했습니다. 그래서 절차를 길게 지시하는 대신 방향만 주는 쪽으로 다시 만들었고, 다음을 원칙으로 삼았습니다.

- **best practice를 따른다.** Anthropic의 [Claude prompting best practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices)를 참조해 skill을 썼습니다.
- **호출은 명시적으로 한다.** 자동 호출은 같은 상황에서도 skill이 쓰일지 말지가 매번 달라질 수 있어(non-deterministic) 불편했습니다. 그래서 사용자가 `/`로 부를 때만 실행합니다.
- **단계마다 독립된 지능을 쓴다.** 하나의 LLM이 처음부터 끝까지 맡는 대신, 단계마다 새 세션에서 모델을 골라 실행할 수 있습니다. 특히 리뷰는 구현 대화를 모르는 독립 세션에서, 구현과 다른 LLM으로도 돌릴 수 있게 했습니다. 그래서 단계 사이는 대화가 아니라 산출물 파일로 잇습니다.
- **skill을 명확하고 작게 만든다.** 나중에 고치거나 retire하기 쉽도록 skill마다 맡는 일을 좁게 두었습니다.

> skill 지시문(`SKILL.md`)과 공용 규약(`packages/minipowers/skills/_shared/conventions.md`)은 한국어로 쓰여 있습니다.

---

## 핵심

코드 변경 한 건을 **설계 → 구현 → 리뷰 → 기록** 네 단계로 진행합니다. 단계마다 skill 하나가 맡고, 결과를 파일로 남깁니다. minipowers는 MCP 서버 없이 skill만 포함합니다.

```mermaid
flowchart TB
    todo([todo]) --> design["/spec-design"]
    design -.-> spec[/"spec.md"/]
    design ==> implement["/spec-implement"]
    spec -.-> implement

    implement ==> defect{"spec 결함?"}
    defect -- "예: 후속 todo" --> todo
    defect -- 아니오 --> prog[/"커밋들 + progress.md"/]
    prog -.-> review["/spec-review"]
    defect ==> review

    review -.-> find[/"findings.md"/]
    review ==> fix{"needs fixes?"}
    find -.-> fix
    fix -- "예: 수정 모드" --> implement
    fix -- 아니오 --> digest["/spec-digest"]

    digest -.-> dig[/"digest.md + index.md"/]
```

실선은 실행 순서이고, 점선은 각 단계가 남기는 산출물과 그것을 읽는 다음 단계입니다.

- **산출물이 쌓인다.** 뒤 단계는 앞 단계들의 산출물을 모두 넘겨받습니다. 예를 들어 리뷰는 `spec.md`, `progress.md`, 구현 커밋의 diff를 함께 읽고, 기록은 여기에 `findings.md`와 소스코드를 더해 읽습니다.
- **분기는 두 곳이다.** 구현 중 spec의 결함으로 더 나아갈 수 없으면 승인된 spec을 고치지 않고 멈춰서 후속 todo(`docs/minipowers/todo/<stem>-followup.md`)를 남깁니다. 그 todo로 `/spec-design`부터 새 사이클을 돕니다. 리뷰가 `needs fixes`이면 구현의 수정 모드로 돌아가 고치고 다시 리뷰합니다. 수정 라운드는 최대 2회이고, 그 뒤에 남은 항목은 사용자가 `/spec-implement <작업 폴더> --triage`로 판정합니다.
- **끝맺음은 사람이 정한다.** push와 PR은 어느 단계도 하지 않습니다. 병합은 `ready to merge` 판정 뒤 `/spec-digest`가 사용자에게 물어 승인받았을 때만 로컬에서 합니다.

| 단계 | 호출 | 입력 | 산출물 |
| --- | --- | --- | --- |
| 1. 설계 | `/spec-design <todo 파일 또는 문장>` | todo, 코드베이스, 사용자와의 질의응답 | `spec.md`(사용자와 질의응답으로 정하고 승인받은 설계도)와 그것을 커밋 하나로 담아 메인 체크아웃에 checkout된 feature 브랜치 |
| 2. 구현 | `/spec-implement <작업 폴더> [--triage]` | spec, 프로젝트 지시 파일, 소스코드 | 슬라이스별 커밋, `progress.md`. spec 결함으로 멈추면 후속 todo도 |
| 3. 리뷰 | `/spec-review <작업 폴더>` | spec, `기준 커밋..HEAD` diff | `findings.md`(구현 대화를 모르는 새 세션에서 spec 기준으로 diff를 검토한 지적) |
| 4. 기록 | `/spec-digest <작업 폴더>` | spec, progress.md, findings.md, 소스코드 | `digest.md`(소스코드로 확인한 결과 중심 기록), `docs/minipowers/index.md`(작업 목록 색인) |

작업 하나는 `docs/minipowers/<날짜-번호-주제>/` 폴더 하나에 모이고, 인자의 `<작업 폴더>`가 이 경로입니다.

세 가지 원칙이 전부입니다.

- **각 단계는 앞 단계의 산출물만으로 독립해서 진행한다.** 대화 context는 단계 사이로 이어지지 않고, 뒤 단계는 앞 단계들이 남긴 산출물만 받습니다. 그래서 compact나 세션 교체로 대화가 사라져도 결정은 남고, 각 단계를 새 세션·다른 모델에서 이어받을 수 있습니다. 이것이 minipowers의 핵심입니다.
- **명시적 호출로 실행한다.** Claude Code에서는 `/spec-design`, Codex에서는 `$spec-design`처럼 사용자가 직접 부릅니다. frontmatter의 `disable-model-invocation: true` 때문에 Claude Code에서는 "리뷰해줘" 같은 자연어로 시작되지 않습니다. `/spec`까지 입력하면 각 skill의 `argument-hint`가 인자 형식을 보여 줍니다. 두 도구 모두 세션이 시작될 때 skill을 쓰라는 지시를 주입하지 않습니다.
- **결정은 설계 단계에서 끝낸다.** 사용자에게 설계를 묻는 skill은 `spec-design`뿐입니다. 나머지 셋은 설계에 관한 질문을 하지 않고 승인된 spec을 따르며, 멈추는 경우는 [정지 조건 넷](packages/minipowers/skills/_shared/conventions.md#정지-조건)뿐입니다.

`spec-review`는 사용자가 모델과 effort를 선택한 새 독립 세션에서 실행합니다. 구현 때와 다른 LLM을 써도 됩니다. context 0은 이전 대화 이력·요약·메모리를 전달하지 않는다는 뜻이며, 리뷰는 저장된 spec·progress·findings, 프로젝트 지시 파일, 코드베이스와 git diff, 직접 실행한 테스트 결과에 의존합니다. 최초 리뷰와 재리뷰 모두 이 방식으로 진행하며 subagent로 자동 위임하지 않습니다. 추가 리뷰 기준은 승인된 spec에 기록합니다.

이름의 "mini"는 기능이 적다는 뜻이 아니라, 에이전트에게 주는 개입을 최소로 줄였다는 뜻입니다.

---

## 산출물 위치

```
docs/minipowers/
├── index.md
├── todo/<이름>.md                 (spec 결함으로 사이클이 멈추면 `<stem>-followup.md`도 여기 생긴다)
└── <yyyy-mm-dd-##-subject>/
    ├── spec.md
    ├── progress.md
    ├── findings.md
    ├── findings-todo.md           (미룬 지적이 있을 때만)
    └── digest.md
```

작업 하나가 폴더 하나입니다. 네 skill의 인자는 이 폴더 경로입니다. 승인된 spec.md는 고치지 않습니다. 일회용 중간물은 `.minipowers/`, 격리 작업 공간은 `.worktrees/`에 두고, 둘 다 `.gitignore`에 들어갑니다. 자세한 규칙은 [conventions.md](packages/minipowers/skills/_shared/conventions.md)에 있습니다.

## 기록되는 것

- **TDD 증거:** progress.md에 슬라이스마다 `RED` 줄(구현 전 실패한 테스트) 또는 `RED 없음` 줄이 남습니다. spec-review는 이 줄이 없는 슬라이스를 지적합니다.
- **기준 테스트:** 첫 슬라이스 전에 전체 테스트를 한 번 돌려 progress.md 머리말에 적습니다. 기준 커밋에서 이미 실패하던 테스트는 spec-review가 이번 변경의 지적으로 올리지 않습니다.
- **반박:** spec-implement는 틀렸다고 판단한 리뷰 지적을 고치지 않고 근거와 함께 반박할 수 있습니다. 재리뷰가 코드로 확인해 WITHDRAWN 또는 NOT ADDRESSED로 판정합니다.
- **사용자 판정:** 리뷰 지적을 모두 고칠 필요는 없습니다. `/spec-implement <작업 폴더> --triage`는 지적마다 `수정`, `반박`, `무시`, `todo` 중 하나를 추천하고, 사용자가 정한 판정을 findings.md에 적은 뒤 `수정` 항목만 고칩니다. 재리뷰는 `무시`와 `todo`를 다시 문제 삼지 않습니다. 미룬 항목은 작업 폴더의 `findings-todo.md` 하나에 모입니다.
- **슬라이스 모델:** spec의 슬라이스에 `- 모델: <sonnet | opus | fable>`을 적으면 병렬 구현 때 그 슬라이스의 subagent 모델이 정해집니다. 아래 "모델 선택"을 봅니다.

## 모델 선택

skill이 모델을 고르는 곳은 spec-implement의 orchestrator 방식 하나뿐입니다. 이 방식은 subagent를 띄우는 도구가 있고 서로 의존하지 않는 슬라이스가 둘 이상일 때 씁니다. 나머지 단계는 skill을 부른 세션의 모델로 돕니다.

| 단계 | 쓰는 모델 |
| --- | --- |
| spec-design | 세션 모델. spec의 슬라이스에 `- 모델:` 줄을 적기만 합니다 |
| spec-implement (inline 방식, 수정 모드) | 세션 모델 |
| spec-implement (orchestrator 방식) | 컨트롤러는 세션 모델, 구현·검사 subagent는 아래 표 |
| spec-review | 세션 모델. subagent에 맡기지 않습니다 |
| spec-digest | 세션 모델 |

spec의 `- 모델:` 값은 런타임마다 다음 모델로 바뀝니다.

| spec의 `- 모델:` 값 | Claude Code (`Agent`) | Antigravity (`invoke_subagent`) | Codex 등 | 언제 적나 |
| --- | --- | --- | --- | --- |
| `sonnet` | `sonnet` | `hydrogen` | 지정하지 않음 (기본 모델) | 기계적인 변경 |
| 줄 없음 또는 `opus` | `opus` | `neon` | 지정하지 않음 | 기본 |
| `fable` | `fable` | `carbon` | 지정하지 않음 | 잘못되면 다른 슬라이스나 기존 동작까지 깨지는 변경(동시성, 트랜잭션, 보안, 공유 파싱 문자열) |

- **구현 subagent:** 위 표의 값입니다.
- **검사 subagent:** 기본 모델(`opus` / `neon`)입니다. 구현 모델이 `sonnet` / `hydrogen`이면 그 모델을 씁니다. 검사는 구현 모델보다 큰 모델을 쓰지 않습니다.
- **수정:** 처음 구현한 subagent와 같은 모델입니다.

## 작업 폴더 흐름

모든 작업은 메인 체크아웃에서 하고, 사이클은 한 번에 하나만 돕니다. 사이클이 도는 동안 메인 체크아웃에서 다른 작업을 하지 않습니다.

1. `/spec-design`은 시작할 때 메인 체크아웃이 깨끗하고 기반 브랜치(예: `dev`)에 있는지 확인한 뒤, spec 초안을 `docs/minipowers/<stem>/spec.md`에 커밋하지 않은 채 씁니다. 승인하면 초안 밖에 변경이 없는지 다시 확인하고 `git switch -c <브랜치>`로 옮긴 뒤 spec.md를 커밋합니다. 이 승인 커밋이 브랜치의 유일한 커밋입니다. 이후 메인 체크아웃은 feature 브랜치에 있습니다.
2. `/spec-implement`, `/spec-review`, `/spec-digest`는 spec의 브랜치가 checkout된 폴더에서 작업합니다. 보통 메인 체크아웃입니다. 브랜치가 어디에도 checkout되어 있지 않으면 `git switch <브랜치>` 뒤 다시 부르라고 안내합니다.
3. 메인 체크아웃을 그대로 쓰므로 gitignore된 파일(의존성, `.env`나 `appsettings.json` 같은 로컬 설정)도 그대로 있습니다. 병렬 구현이 만드는 슬라이스 worktree(`.worktrees/<stem>-slice-N`)에만 없습니다. `/spec-implement`는 프로젝트 지시 파일(CLAUDE.md 등)에 `minipowers worktree 복사: .env, src/appsettings.Development.json`처럼 적은 파일을 그 worktree에 복사하고, 의존성 설치 명령을 돌립니다. 없는 파일 때문에 테스트가 실패하면 기존 실패로 넘기지 않고 멈춥니다.
4. `/spec-digest`는 판정이 `ready to merge`이면 브랜치를 정리할지 묻습니다. 승인하면 bash 스크립트 하나로 추적 중인 `docs/minipowers/` 변경(todo · spec)을 feature 브랜치에 커밋하고, 기반 브랜치로 옮겨 `--no-ff`로 병합한 뒤, feature 브랜치와 `.minipowers/<stem>/`을 지웁니다. push는 하지 않습니다.

거절하면 병합은 프로젝트의 git 규칙대로 사용자가 하고, 병합 뒤 메인 체크아웃에서 직접 정리합니다.

```bash
git switch <기반 브랜치>
git branch -d <브랜치>
rm -rf .minipowers/<stem>/
```

---

## db-first

AI가 스키마를 추측하지 않고 실제 MS SQL DB를 보고 작업하게 하는 MCP 서버(`db-fetcher`)입니다. skill은 없습니다. 설치한 뒤 "Orders 테이블 스키마 보여줘"처럼 요청하면 에이전트가 도구를 부릅니다.

| 하는 일 | 도구 |
| --- | --- |
| 연결 설정 확인 | `list_connections` |
| 스키마 조회 | `get_all_tables`, `get_table_schema`, `get_relationships`, `get_indexes`, `get_stored_procedures` |
| 데이터 조회 | `get_sample_data`, `run_select_query` |
| SQL 실행 (쓰기 포함) | `execute_sql` |

- **프로젝트마다 설정 파일이 필요합니다.** 프로젝트 루트에 `.db-fetcher.json`을 만듭니다. [예시 파일](packages/db-first/.db-fetcher.example.json)을 복사해 고치면 됩니다. DB 비밀번호가 들어가므로 반드시 `.gitignore`에 추가합니다.
- **기본은 조회 전용입니다.** `"readonly": false`로 적은 환경에서만 `execute_sql`을 쓸 수 있습니다. 조회 전용 환경은 쓰기 권한이 없는 DB 계정만 연결을 허용합니다.
- **한 서버의 DB 여러 개를 쓸 수 있습니다.** `database`에 이름을 배열로 적습니다.

연결 설정, 환경별 권한, 설정 파일 탐색 순서는 [db-first README](packages/db-first/README.md)에 있습니다.

---

## 🚀 설치 (최초 1회)

Claude Code 명령은 **대화창**에, Codex와 Antigravity(`agy`) 명령은 **터미널**에 입력합니다. 마켓플레이스는 한 번만 등록하면 두 플러그인에 모두 쓰입니다.

| 하고 싶은 일 | Claude Code | Codex CLI | Antigravity CLI (`agy`) |
| --- | --- | --- | --- |
| 1. 마켓플레이스 등록 | `/plugin marketplace add pyan-labs/pyan-minipowers` | `codex plugin marketplace add pyan-labs/pyan-minipowers` | 별도 등록 없이 바로 설치 가능 |
| 2-1. minipowers 설치 | `/plugin install minipowers@pyan-minipowers` | `codex plugin add minipowers@pyan-minipowers` | `agy plugin install https://github.com/pyan-labs/pyan-minipowers/tree/main/dist/minipowers` (또는 로컬 `dist/minipowers` 경로) |
| 2-2. db-first 설치 | `/plugin install db-first@pyan-minipowers` | `codex plugin add db-first@pyan-minipowers` | `agy plugin install https://github.com/pyan-labs/pyan-minipowers/tree/main/dist/db-first` (또는 로컬 `dist/db-first` 경로) |
| 3. 설치 확인 | `/plugin` | `codex plugin list` (skill 목록은 세션에서 `/skills`) | `agy plugin list` |
| 업데이트 | `/plugin marketplace update pyan-minipowers` 후 `/plugin update minipowers@pyan-minipowers` | `codex plugin marketplace upgrade pyan-minipowers` 후 `codex plugin add minipowers@pyan-minipowers` | `agy plugin install` 다시 실행 |
| 플러그인 제거 | `/plugin uninstall minipowers@pyan-minipowers` | `codex plugin remove minipowers@pyan-minipowers` | `agy plugin uninstall minipowers` |
| 마켓플레이스 해제 | `/plugin marketplace remove pyan-minipowers` | `codex plugin marketplace remove pyan-minipowers` | 해당 없음 |

- 업데이트와 제거 명령은 minipowers 기준입니다. db-first는 플러그인 이름 `minipowers`를 `db-first`로 바꿉니다. 마켓플레이스 이름 `pyan-minipowers`는 그대로 둡니다.
- Claude Code에서 설치 위치(scope)를 물으면 **user**를 고릅니다. project로 설치하면 그 프로젝트에서만 쓸 수 있습니다.
- 설치하면 skill과 MCP 서버가 자동 등록됩니다. minipowers는 따로 준비할 것이 없고, db-first는 프로젝트마다 `.db-fetcher.json`이 필요합니다.
- minipowers를 쓸 때는 **superpowers를 설치하지 않습니다.** superpowers가 세션마다 자기 skill을 쓰라는 지시를 주입해 minipowers 흐름과 충돌합니다.
- 변경 내역은 [CHANGELOG](CHANGELOG.md)에 있습니다. 업데이트 후에는 새 세션에서 쓰거나, Claude Code에서 `/reload-plugins`로 다시 불러옵니다.

### 요구사항

**minipowers**

- spec-implement의 스크립트 세 개(`workspace`, `slice-brief`, `review-package`)는 bash입니다. Windows에서는 Git Bash가 필요합니다.
- 네 skill 모두 로드한 SKILL.md가 있는 폴더를 기준으로 공용 규약(`../_shared/conventions.md`)과 템플릿·스크립트(`./<파일>`)를 찾습니다. 명령의 `<SKILL_DIR>`는 셸에서 접근 가능한 실제 절대경로로 바꾸고 인용합니다. Claude Code와 Codex 모두 호스트의 변수 치환에 의존하지 않습니다.
- spec-implement의 병렬 실행은 subagent를 띄우는 도구(Claude Code의 `Agent`, Antigravity의 `invoke_subagent`, Codex의 subagent 도구 등)가 있을 때만 씁니다. 없으면 에이전트 하나가 순서대로 구현합니다.

**db-first**

- Node.js 22 이상이 필요합니다. SQL Server는 2017 이상을 권장합니다.

---

## superpowers와 무엇이 다른가

[superpowers](https://github.com/obra/superpowers)는 AI 코딩 에이전트에게 brainstorming, TDD, 계획, 리뷰 같은 개발 습관을 skill로 가르치는 훌륭한 플러그인입니다. minipowers는 그 아이디어에서 출발했고, 써 보며 부딪힌 두 가지를 다르게 풀었습니다.

| | superpowers | minipowers |
| --- | --- | --- |
| skill을 실행하는 때 | 세션 시작·clear·compact마다 "skill을 써라"는 지시를 주입해, 원하지 않는 순간에도 끼어든다 | 사용자가 `/`로 부를 때만 |
| 단계를 잇는 것 | 대화 컨텍스트 | 각 단계가 남기는 산출물 (`spec.md`, `progress.md`, `findings.md`) |

## 출처

`packages/minipowers/skills/spec-implement/scripts/`의 세 스크립트는 superpowers(MIT, Jesse Vincent)의 스크립트를 경로와 제목 패턴만 바꿔 가져왔습니다. 각 파일 머리에 출처를 적었고, 원본 라이선스 전문은 [LICENSE-superpowers](packages/minipowers/skills/spec-implement/scripts/LICENSE-superpowers)에 있습니다.

> minipowers는 superpowers에서 영감을 받은 독립 프로젝트입니다. superpowers 프로젝트나 원작자 Jesse Vincent와 관계가 없습니다.
