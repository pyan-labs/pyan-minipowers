# minipowers 공용 규약

minipowers의 네 스킬(spec-design · spec-implement · spec-review · spec-digest)이 공유하는 규칙이다. 각 스킬은 시작할 때 이 문서(각 SKILL.md 기준 `../_shared/conventions.md`)를 읽는다. 여기 적힌 것을 각 SKILL.md는 반복하지 않고 가리킨다.

프로젝트 지시 파일(CLAUDE.md, AGENTS.md, GEMINI.md 등)이 이 규약과 다르게 정한 것이 있으면 지시 파일을 따른다.

## 작업 위치 결정

spec-implement · spec-review · spec-digest는 시작할 때 이 절로 읽을 spec.md와 작업 위치를 정한다. spec-design은 이 절을 쓰지 않는다. 초안은 메인 체크아웃에 쓰고, 승인 때 메인 체크아웃을 spec의 브랜치로 옮긴다(spec-design/SKILL.md 8절). 그래서 작업 위치는 보통 메인 체크아웃이다. 이 세 스킬은 작업 위치를 찾으려고 브랜치를 바꾸지 않는다. 바꿔야 하면 안내만 한다.

### 정상 시나리오

인자는 작업 폴더 `docs/minipowers/<stem>/` 하나다. `spec.md` 경로를 받으면 그 폴더로 본다. spec-implement는 `--triage` 옵션을 함께 받는다. 인자가 없으면 넣을 것을 한 줄로 안내하고 끝낸다.

1. **spec.md를 읽는다.** 현재 체크아웃의 `docs/minipowers/<stem>/spec.md`다. 없으면 문제 시나리오 1로 간다. 머리말에서 `- 브랜치:`와 `- 기준 커밋:` 값을 얻는다. 백틱과 괄호 설명은 뗀다.
2. **작업 위치를 정한다.** spec의 브랜치가 checkout된 폴더다. 현재 체크아웃의 브랜치가 spec의 브랜치이면 현재 체크아웃이다. 아니면 `git worktree list --porcelain`에서 `branch refs/heads/<브랜치>` 줄이 있는 항목의 `worktree` 경로다. 어디에도 없으면 문제 시나리오 2로 간다.
3. **이후 모든 읽기, 쓰기, 명령, 커밋은 작업 위치에서 한다.** spec.md, progress.md, findings.md도 작업 위치의 것이다.

예외: spec-digest는 병합 뒤에도 부른다. spec의 브랜치가 어디에도 checkout되어 있지 않으면 1에서 spec.md를 읽은 폴더가 작업 위치이고, 커밋하지 않는다.

### 문제 시나리오

정상 시나리오로 작업 위치가 나오지 않는 경우다. 해당하는 것 하나를 따른다.

1. **현재 체크아웃에 spec.md가 없다.** 메인 체크아웃이 spec의 브랜치가 아닌 곳(기반 브랜치 등)에 있는 경우다. `docs/minipowers/<stem>/spec.md`를 가진 로컬 브랜치를 찾는다.
   ```bash
   for b in $(git for-each-ref --format='%(refname:short)' refs/heads); do
     git cat-file -e "$b:docs/minipowers/<stem>/spec.md" 2>/dev/null && echo "$b"
   done
   ```
   - 없으면 현재 브랜치 이름과 함께 "`/spec-design`을 먼저 실행한다"고 안내하고 끝낸다.
   - 여럿이면 목록을 보고하고 끝낸다.
   - 하나면 `git show <브랜치>:docs/minipowers/<stem>/spec.md`로 머리말의 `- 브랜치:` 값을 읽어 찾은 브랜치와 같은지 확인한다. 다르면 두 이름을 보고하고 끝낸다. 같으면 정상 시나리오 2로 작업 위치를 찾는다. 그 브랜치가 어디에도 checkout되어 있지 않으면 2로 간다.
2. **spec의 브랜치는 있는데 어디에도 checkout되어 있지 않다.** spec-digest가 정상 시나리오 1에서 spec.md를 읽었으면 정상 시나리오의 예외대로 진행한다. 그 밖에는 세 스킬 모두 현재 브랜치 이름과 spec의 브랜치를 넣어 "메인 체크아웃에서 `git switch <브랜치>`로 옮긴 뒤 다시 실행한다"고 안내하고 끝낸다. 스킬이 직접 옮기지 않는다. progress.md, findings.md, digest.md는 쓰지 않는다.
3. **spec.md는 있는데 spec의 브랜치가 없다.**
   - spec-implement: spec-design이 승인 단계를 끝내지 않은 것이다. 그렇게 안내하고 끝낸다.
   - spec-review: 현재 브랜치 이름과 spec의 브랜치를 보고하고 끝낸다. findings.md는 쓰지 않는다. spec의 브랜치가 아닌 곳에서 `<기준 커밋>..HEAD`는 다른 작업의 커밋을 담기 때문이다.
   - spec-digest: 정상 시나리오의 예외대로 진행한다.

## 스킬 파일 경로

스킬에 딸린 파일은 로드한 SKILL.md가 있는 폴더를 기준으로 찾는다. 프로젝트의 현재 작업 디렉터리나 worktree로 기준을 바꾸지 않는다. 보조 문서에서도 그 문서가 속한 스킬의 SKILL.md를 기준으로 한다.

- 이 규약: `../_shared/conventions.md`
- 각 스킬의 템플릿, 프롬프트, 스크립트: `./<파일>`
- 명령 예시의 `<SKILL_DIR>`는 그 SKILL.md가 있는 폴더의 절대경로를 뜻하는 자리표시자다. 실행 전에 사용할 셸에서 접근 가능한 실제 경로로 바꾸고, 공백이 있는 경로도 인자 하나가 되도록 인용한다. 호스트의 변수 치환이나 환경변수에 의존하지 않는다.

## 폴더 구조

```
docs/minipowers/
├── index.md                          spec-digest가 매번 다시 생성하는 누적 목록
├── todo/<이름>.md                    사용자가 쓰는 todo. 형식은 자유. spec-design의 입력. spec 결함으로 멈춘 사이클의 todo는 spec-implement가 쓴다("중단 todo" 절)
└── <stem>/                           작업 하나 = 폴더 하나
    ├── todo.md                       이 사이클의 원 요구. spec-design이 승인 때 todo 파일을 옮겨 오거나 요구 문장으로 만든다
    ├── spec.md                       spec-design이 쓴다. "원 요구"가 todo.md를 링크한다. 승인 뒤에는 고치지 않는다. 바꿀 것이 생기면 새 todo로 새 사이클을 돈다
    ├── progress.md                   spec-implement가 쓴다
    ├── findings.md                   spec-review가 쓴다. "사용자 판정" 절만 spec-implement 판정 모드가 쓴다. spec-implement 수정 모드가 읽는다
    ├── findings-todo.md              다음으로 미룬 finding. 있을 때만. spec-implement 판정 모드가 쓴다("미룬 finding의 todo" 절)
    └── digest.md                     spec-digest가 쓴다

.minipowers/<stem>/work/              subagent에게 넘기는 brief · report · diff 패키지. 일회용
.worktrees/<stem>-slice-N             orchestrator가 슬라이스마다 만드는 격리 작업 공간. 병합 뒤 지운다
```

`docs/minipowers/`가 없으면 spec-design이 만든다. spec 브랜치는 메인 체크아웃에 checkout되므로 `docs/minipowers/<stem>/`도 메인 체크아웃 안에 있다. `.minipowers/`와 `.worktrees/`는 **메인 체크아웃의 루트**에 둔다. 그 경로는 어디서 실행하든 아래 명령의 첫 줄 `worktree <경로>`에서 얻고, subagent에게는 절대경로로 넘긴다. worktree 안에서 실행한 `git rev-parse --show-toplevel`은 그 worktree의 루트를 돌려주므로 쓰지 않는다.

```bash
git worktree list --porcelain | head -1
```

`index.md`는 spec-digest가 브랜치마다 전체를 다시 생성하므로, 병합하지 않은 브랜치가 둘 이상 남아 있으면 병합 때 충돌할 수 있다. 충돌하면 병합 뒤 `/spec-digest`를 다시 불러 재생성한다.

| 파일 | 쓰는 스킬 | 읽는 스킬 |
|---|---|---|
| `spec.md` | spec-design | spec-implement · spec-review · spec-digest |
| `<stem>/todo.md` | spec-design(승인 때 옮기거나 만든다) | 사람 |
| `todo/<stem>-followup.md` | spec-implement(spec 결함으로 멈출 때) | spec-design |
| `progress.md` | spec-implement | spec-review · spec-digest |
| `findings-todo.md` | spec-implement(판정 모드) | spec-digest · 사람 |
| `findings.md` | spec-review, spec-implement(판정 모드가 `## 사용자 판정` 절만) | spec-implement(판정 모드 · 수정 모드) · spec-review(재리뷰) · spec-digest |
| `digest.md`, `index.md` | spec-digest | 사람 |

각 파일의 절 제목과 줄 형식은 그 파일을 쓰는 스킬의 템플릿이 정한다. 읽는 스킬은 그 템플릿의 제목 문자열을 그대로 찾는다.

## stem 규칙

`<stem>`은 `yyyy-mm-dd-##-subject`다.

- `yyyy-mm-dd`는 spec을 쓴 날이다. 날짜는 기억으로 쓰지 않고 실행해서 얻는다.
  ```bash
  date +%F
  ```
  ```powershell
  (Get-Date).ToString('yyyy-MM-dd')
  ```
- `##`는 그날의 2자리 일련번호다. 병합 전 spec은 feature 브랜치에만 있으므로, 메인 체크아웃의 `docs/minipowers/`(커밋하지 않은 초안 포함)와 모든 로컬 브랜치의 `docs/minipowers/`에서 같은 날짜로 시작하는 폴더를 모두 찾아 가장 큰 번호에 1을 더한다. 그날 첫 폴더면 `01`이다.
  ```bash
  for b in $(git for-each-ref --format='%(refname:short)' refs/heads); do
    git ls-tree -d --name-only "$b" docs/minipowers/ 2>/dev/null
  done | sort -u
  ```
- `subject`는 소문자와 하이픈으로 된 짧은 주제어다.

feature 브랜치 이름은 프로젝트 지시 파일의 규칙을 따른다. 규칙이 없으면 stem을 그대로 쓴다.

## 정지 조건

spec-implement · spec-review · spec-digest는 진행 중에 설계에 관한 질문을 하지 않는다. 모호한 것은 spec을 기준으로 스스로 판정하고 `progress.md`에 `Ruling:` 줄로 남긴다.

멈추고 사용자에게 묻는 경우는 다음 넷뿐이다.

1. 되돌릴 수 없거나 파괴적인 조작을 해야 할 때
2. 보안에 민감한 조작을 해야 할 때. worktree에 없는 설정 파일이나 비밀 값이 필요할 때도 여기 해당한다("worktree 준비" 절)
3. worktree 밖으로 나가는 부작용이 생길 때. 병합, 공유 브랜치로 push, 배포가 여기 해당한다
4. spec이 틀려서 어느 방향으로 가도 추측일 때. 이 경우 spec 결함을 보고하고 끝낸다. spec-implement는 끝내기 전에 "중단 todo" 절대로 todo를 쓴다. 승인된 spec은 고치지 않는다. 고치는 일은 그 todo로 도는 새 사이클(spec-design)의 몫이다

spec-implement 판정 모드(`--triage`)가 finding의 처리를 묻는 것은 사용자가 그 질문을 받으려고 부른 것이므로 정지 조건이 아니다.

네 스킬 모두 push · Pull Request 생성을 하지 않는다. 사이클을 기반 브랜치에 병합하는 것은 spec-digest가 사용자 승인을 받아 한다(spec-digest/SKILL.md 7절). 마무리 보고의 마지막 줄에 사용자가 할 다음 단계 하나를 적는다.

## 중단 todo

사이클이 spec 결함(정지 조건 4)으로 멈추면 spec-implement가 다음 사이클의 입력으로 todo 하나를 쓴다. spec을 고치는 대신 새 사이클로 고친다. 정지 조건 1~3은 사용자가 허락하거나 조건을 채운 뒤 같은 작업 폴더로 이어 가는 것이므로 todo를 쓰지 않는다. 사용자의 허락은 progress.md의 `승인:` 줄로 남긴다.

- 위치: `<메인 체크아웃 루트>/docs/minipowers/todo/<stem>-followup.md`. 폴더가 없으면 만든다. 같은 이름이 이미 있으면 덮어쓰지 않고 `<stem>-followup-2.md`, `-3.md`처럼 처음 비는 번호를 쓴다.
- 커밋하지 않는다. todo는 브랜치 밖의 사용자 파일이다. 다음 사이클의 spec-design이 승인 때 이 파일을 새 작업 폴더의 `todo.md`로 옮겨 커밋한다.
- 형식은 아래 그대로다. spec-design이 이 파일을 읽어 새 spec의 입력으로 쓴다.

```markdown
# <해결할 것을 한 줄로> (spec 결함으로 중단된 <stem>의 후속)

- 중단된 작업: docs/minipowers/<stem>/spec.md
- 브랜치: <브랜치> (중단 시점 HEAD <sha>)
- 기준 커밋: <sha>

## spec 결함

progress.md의 `spec 결함:` 줄과 같은 내용. 틀린 전제 또는 항목과 확인한 결과를 `파일:줄`이나 명령 출력으로 쓴다.

## 끝난 것

progress.md의 `슬라이스 N: complete (commits <a>..<b>)` 줄마다 슬라이스 이름과 그 커밋 범위. 없으면 "없음".

## 남은 것

complete가 아닌 슬라이스의 제목과 Files. 없으면 "없음".

## 해결할 요구

새 사이클이 해결할 것. 원 spec의 요구 가운데 아직 이뤄지지 않은 것과 spec 결함을 고친 요구를 문장으로 쓴다.

## 사용자가 할 일

새 사이클을 시작하기 전에 사용자가 결정하고 실행할 것. "끝난 것"이 있으면 다음 두 줄을 그대로 쓴다. 없으면 "없음".
- 끝난 슬라이스의 커밋을 이어받으려면 브랜치 `<브랜치>`를 프로젝트의 git 규칙대로 기반 브랜치에 병합하고, 메인 체크아웃을 기반 브랜치로 옮긴 뒤 `/spec-design <이 파일>`을 부른다. 새 spec의 기준 커밋은 승인 시점의 HEAD다.
- 이어받지 않으면 병합하지 않고 메인 체크아웃을 기반 브랜치로 옮긴 뒤 `/spec-design <이 파일>`을 부른다. 새 사이클이 끝난 슬라이스를 다시 만든다. 브랜치 `<브랜치>`는 새 spec이 승인된 뒤 지운다. 새 spec을 쓸 때 그 브랜치의 spec.md를 읽기 때문이다.
```

이 todo로 시작하는 사이클은 독립된 사이클이다. spec-design은 이 파일을 다른 todo와 같게 다루고, 앞 사이클의 브랜치를 기준 커밋으로 쓰지 않는다. 그 브랜치의 spec.md는 읽는다(spec-design/SKILL.md 3절). 이어받을지는 사용자가 "사용자가 할 일"을 보고 정한다.

## 미룬 finding의 todo

spec-implement 판정 모드에서 사용자가 `todo`로 정한 finding을 적는 파일이다. 위치는 `docs/minipowers/<stem>/findings-todo.md`이고, **사이클 하나에 파일 하나**다. 같은 폴더의 `todo.md`는 이 사이클의 원 요구이므로 건드리지 않는다.

파일이 이미 있으면 항목을 덧붙이고, 다시 판정해 `todo`가 아니게 된 항목은 뺀다. 남은 항목이 없으면 파일을 지운다. findings.md와 함께 커밋한다. 항목을 골라 새 todo로 나누고 `/spec-design`을 부르는 일은 나중에 사용자가 한다.

형식은 아래와 같다. finding을 보지 않아도 이해되게 쓴다.

```markdown
# <stem> 리뷰에서 미룬 항목

- 나온 작업: docs/minipowers/<stem>/spec.md
- 리뷰: docs/minipowers/<stem>/findings.md

## <ID> <한 줄 제목>

- 위치: <파일:줄>
- 문제: <무엇이 왜 문제인지>
- 제안: <어떻게 고칠지>
- 미룬 이유: <사용자 판정의 이유>
```

## gitignore 처리

`.minipowers/` 또는 `.worktrees/`를 처음 만드는 스킬은 프로젝트 루트의 `.gitignore`를 확인한다.

- 해당 줄(`.minipowers/`, `.worktrees/`)이 없으면 파일 끝에 줄바꿈을 확인한 뒤 추가한다.
- 있으면 건드리지 않는다.
- `.gitignore`가 없으면 두 줄로 새로 만든다.

## worktree 준비

새로 만든 worktree(orchestrator의 슬라이스 worktree)에는 gitignore된 파일이 없다. 의존성 폴더, 로컬 설정 파일, 비밀 값이 여기 든다. 작업 위치가 메인 체크아웃이면 이 파일들이 이미 있으므로 복사할 것이 없다. 다음 두 단계를 합쳐 "준비"라고 부르고, 준비를 하는 때는 spec-implement/SKILL.md "준비와 기준 테스트"와 orchestrator.md가 정한다.

1. **파일 복사.** 프로젝트 지시 파일에 `minipowers worktree 복사:`로 시작하는 줄이 있으면, 그 뒤에 쉼표로 나열한 경로(메인 체크아웃 루트 기준)를 메인 체크아웃에서 worktree의 같은 경로로 복사한다. 이 목록을 "복사 목록"이라 부른다. 대상이 메인 체크아웃 자신이면 복사하지 않고 메인 체크아웃에 없는 경로만 확인한다.
   - 목록에 있는 파일만 복사한다. 목록은 사용자가 미리 허락한 것이므로 정지 조건 2에 해당하지 않는다. 목록 밖의 gitignore된 파일은 복사하지 않는다.
   - worktree에 같은 경로의 파일이 이미 있으면 덮어쓰지 않는다.
   - 메인 체크아웃에 없는 경로는 건너뛰고, 건너뛴 경로를 마무리 보고의 수동 확인 항목에 적는다.
   - 예: `minipowers worktree 복사: .env, src/backend/appsettings.Development.json`
2. **준비 명령.** 프로젝트 지시 파일에 준비 명령(의존성 설치 등)이 있으면 그것을, 없으면 저장소의 lock 파일로 정해지는 표준 설치 명령(`pnpm install`, `npm ci`, `dotnet restore` 등)을 worktree에서 한 번 돌린다. 해당하는 것이 없으면 건너뛴다.

준비 뒤에 테스트가 작업 위치나 worktree에 없는 파일 때문에 실패하면 그 실패를 기존 실패로 넘기지 않는다. 목록에 없는 설정 파일, 연결 문자열, 인증서가 여기 해당한다. 그대로 두면 그 테스트가 기준 테스트부터 리뷰까지 전부 제외되어 아무것도 검증되지 않기 때문이다. 정지 조건 2로 멈추고, 빠진 것으로 보이는 파일과 함께 "파일을 메인 체크아웃에 만들고, 슬라이스 worktree에도 필요하면 프로젝트 지시 파일에 `minipowers worktree 복사:` 줄을 추가한 뒤 다시 실행한다"고 보고한다.

## 문체 규칙

네 스킬이 쓰는 문서(spec.md · progress.md · findings.md · findings-todo.md · digest.md · 중단 todo)에 적용한다.

- 독자는 그 작업을 지켜보지 않은 개발자다. 대화에서만 통하는 표현을 쓰지 않는다.
- 문장이 길어져도 풀어 쓴다. 항목이 셋 이상이면 한 줄에 `·`로 잇지 않고 줄을 나눈다.
- 템플릿의 절과 하위 항목을 지우거나 비우지 않는다. 해당 사항이 없으면 "없음"이라고 쓴다.
- 코드의 위치는 `파일:줄`로 가리키고, 함수·메서드·타입 등 심볼이 있는 곳은 `파일:줄 (심볼)`(예: `src/auth.ts:42 (AuthService.login)`)처럼 심볼을 함께 적어 줄 번호가 밀려도 찾을 수 있게 한다.
- 현행 동작의 정본은 소스코드다. spec · progress · findings · digest는 작성 시점의 기록이다. 문서와 소스가 다르면 소스가 맞다.
- 한글로 쓴다. 코드 식별자와 명령은 원문 그대로 둔다.

## 증거 규칙

"테스트가 통과한다", "빌드가 된다", "끝났다"는 **지금 이 메시지에서 돌린 명령의 출력**과 함께 쓴다. 이전에 돌린 결과나 "통과할 것이다"는 증거가 아니다.

| 주장 | 필요한 증거 |
|---|---|
| 테스트가 통과한다 | 지금 돌린 테스트 명령의 출력. 실패 0 |
| 빌드가 된다 | 빌드 명령의 종료 코드 0 |
| 테스트가 동작을 검증한다 | 구현 전 실패 출력(RED)과 구현 후 통과 출력(GREEN) |
| subagent가 작업을 끝냈다 | `git diff`로 변경 내용을 직접 확인한 결과 |
| 수용 기준을 충족했다 | 기준을 한 줄씩 대조한 결과 |
