---
name: spec-review
description: 구현 대화 이력이 없는 독립 세션에서 minipowers 작업의 구현을 리뷰하거나, 저장된 findings.md를 기준으로 재리뷰할 때 사용한다.
argument-hint: "<작업 폴더 docs/minipowers/<stem>/>"
disable-model-invocation: true
---

# spec-review

spec을 기준으로 리뷰하고 `findings.md`를 쓴다. 리뷰 대상은 spec이 아니라 구현이다.

## 근거

- 근거는 디스크의 파일(spec.md, progress.md, findings.md, 프로젝트 지시 파일, 코드), git 이력과 diff, 이번에 돌린 테스트 출력뿐이다.
- 이 세션에 남아 있는 대화 내용은 요구사항이나 완료 증거로 쓰지 않는다.
- 재리뷰에서는 이전 리뷰의 기억 대신 findings.md의 항목과 회차와 `## 사용자 판정` 절, progress.md의 수정과 반박 기록을 읽고, 그 주장을 현재 코드와 대조한다.
- 리뷰를 subagent에 위임하지 않는다.

설계에 관한 질문은 하지 않는다. 파일 누락과 정지 조건은 공용 규약과 아래 절차를 따른다.

## 시작

1. 이 SKILL.md가 있는 폴더를 기준으로 `../_shared/conventions.md`를 읽는다. 스킬에 딸린 파일의 상대경로는 프로젝트의 현재 작업 디렉터리 기준이 아니다. 같은 폴더의 `./findings-template.md`도 읽는다. 이 문서가 반복하지 않는 공용 규칙은 그 문서를 따른다.
2. conventions.md "작업 위치 결정"대로 `<폴더>`, spec.md, 작업 위치를 정한다. 이하 `<폴더>`, 폴더 이름을 `<stem>`이라 부른다. 작업 위치가 나오지 않으면 그 절의 문제 시나리오대로 안내하고 끝낸다. `findings.md`는 쓰지 않는다. 이하 모든 git 명령과 파일 읽기는 작업 위치에서(`git -C <경로>`) 한다.
3. 작업 위치의 spec.md, `progress.md`, 기존 `findings.md`(있으면)를 읽는다. 이하 "수용 기준", "리뷰 기준", "구현 슬라이스"는 spec.md의 것을 쓴다. `progress.md`가 없으면 "구현 기록 없음"으로 보고 계속한다.
4. spec 머리말에서 세 값을 얻는다. 값을 감싼 백틱과 뒤의 괄호 설명은 떼고 읽는다.
   - 기준 커밋: `- 기준 커밋: <sha>` 줄
   - 브랜치: `- 브랜치:` 줄
   - 전체 테스트 명령: `- 전체 테스트 명령:` 줄
5. 작업 위치의 프로젝트 지시 파일(AGENTS.md, CLAUDE.md, GEMINI.md 등)과 리뷰 대상 경로에 적용되는 지침을 읽는다. 이전 세션에서 읽었다고 가정하지 않는다. 현재 실행 환경의 지침 우선순위를 따른다.

## 모드 결정

- 작업 폴더에 `findings.md` 파일이 있으면 **재리뷰 모드**다.
- `findings.md` 파일이 없으면 **전체 리뷰 모드**다.

처음부터 다시 리뷰하려면 사용자가 `findings.md`를 지우고 부른다.

## 공통 원칙

- 발견한 문제는 모두 보고한다. 어느 것을 고칠지는 심각도 분류가 가린다.
- progress.md의 기록은 검증되지 않은 주장이다. 코드를 그 자체로 판단하고, 심각도도 코드만 보고 정한다.
- diff 밖의 코드는 spec의 `## 리뷰 기준`이 가리키는 곳과, 이름 붙일 수 있는 위험(바뀐 함수의 호출부, 공유 상태, API 계약)이 있는 곳만 본다. 무엇을 왜 봤는지 finding이나 리뷰 기준 대조 표에 적는다.
- diff가 커서 한 번에 읽을 수 없으면 `git diff <기준 커밋>..HEAD -- <경로>`로 파일별로 나눠 읽는다.
- 코딩 규칙, 테스트 위치, 커밋 메시지 형식은 프로젝트 지시 파일이 정한다. 지시 파일의 규칙 위반도 finding이다.
- 이 스킬이 쓰는 파일은 `findings.md` 하나다.

## 심각도

- **Critical**: 동작이 틀리거나 데이터가 깨진다.
- **Important**: 고치기 전에는 믿을 수 없다. 다음이 여기 속한다.
  - 빠진 요구사항
  - 삼킨 에러
  - 아무것도 단언하지 않는 테스트
  - spec의 `## 리뷰 기준`이 지적하는 위반(리뷰 기준이 심각도를 따로 정했으면 그 심각도)
  - 결정 1의 TDD 증거 위반: 슬라이스에 `슬라이스 N: RED ...`도 `슬라이스 N: RED 없음 — ...`도 없거나, `RED 없음`인데 그 슬라이스의 diff가 테스트를 두는 곳의 코드를 바꾼 경우
- **Minor**: 다듬기. 테스트 범위를 넓힐 여지, 이름, 중복 등.

## 전체 리뷰 모드

### 1. diff 범위 확인

```bash
git merge-base --is-ancestor <기준 커밋> HEAD
```

종료 코드가 0이 아니면 HEAD가 기준 커밋의 자손이 아니다. 리뷰하지 않고 그 사실과 두 커밋의 sha를 보고하고 끝낸다. `findings.md`는 쓰지 않는다.

`git status --short`가 비어 있지 않으면 커밋되지 않은 변경은 리뷰 대상이 아니라고 findings.md 머리말에 적는다.

```bash
git rev-parse HEAD
git log --oneline <기준 커밋>..HEAD
git diff --stat <기준 커밋>..HEAD
git diff <기준 커밋>..HEAD
```

### 2. 읽는 순서

1. spec의 `## 수용 기준`과 `## 리뷰 기준`
2. spec의 `## 구현 슬라이스`에서 슬라이스별 Files와 완료 판정
3. progress.md에서 `../spec-implement/progress-template.md`의 표에 읽는 스킬로 spec-review가 적힌 줄과 머리말의 `- 기준 테스트:` 줄
4. diff 전체

### 3. TDD 증거와 기준 테스트 확인

- **RED 검사**: 슬라이스마다 `슬라이스 N: RED <테스트 이름> — <실패 요지 한 줄>` 또는 `슬라이스 N: RED 없음 — <테스트를 두지 않는 이유 한 줄>` 줄이 progress.md에 있는지 본다. 둘 다 없으면 Important다. `RED 없음`인데 그 슬라이스의 diff가 테스트를 두는 곳의 코드를 바꿨으면 그것도 Important다.
- **기존 실패**: `- 기준 테스트:` 줄의 실패 목록을 findings.md 머리말 `- 기존 실패: <목록 또는 없음>`에 그대로 옮긴다. 6단계에서 전체 테스트를 돌린 뒤, 이 목록에 있는 테스트가 다시 실패해도 finding으로 올리지 않는다.

### 4. 구현 요약

`findings-template.md`의 `## 구현 요약` 절을 먼저 채운다.

- **바뀐 파일**: `git diff --stat`의 파일마다 생성/변경/삭제와 역할 한 줄.
- **수용 기준별 구현 위치**: 수용 기준마다 구현한 `file:line`과 그것을 검증하는 테스트.
- **동작 흐름**: 수용 기준 하나당 3~5줄. 사용자 행동 → 진입점 → 거치는 계층 → 저장 또는 응답.

이 표를 채우면서 요구사항 대조를 한다. 결과는 Findings에 태그를 붙여 올린다.

- `[Missing]`: 수용 기준이나 슬라이스 Files에 있는데 구현이 없다. progress.md에 했다고 적혔지만 코드에 없는 것도 여기 속한다. Important 이상이다.
- `[Extra]`: 요청에 없는 기능, 과설계, spec이 바꾸지 않는다고 적은 곳의 변경.
- `[Misunderstood]`: 맞는 기능을 틀린 방식으로 만들었거나 다른 문제를 풀었다.

### 5. Findings

- 항목마다 위치(`file:line`), 무엇, 왜, 어떻게를 쓴다.
- 항목은 해당 심각도 절(`### Critical`, `### Important`, `### Minor`) 아래에 두고, 제목은 `#### C1`, `#### I1`, `#### M1`처럼 한 단계 낮은 제목에 심각도 머리글자와 번호로 시작한다. 번호는 findings.md 전체에서 심각도별로 이어진다.
- spec의 `## 리뷰 기준`이 명시한 검사 항목은 하나씩 확인한 곳과 결과를 "리뷰 기준 대조" 표에 적는다. 위반이 없는 항목도 확인한 곳을 적는다.
- spec-implement의 슬라이스 검사가 본 부분도 다시 본다. 이 리뷰는 브랜치 전체를 한 번에 보는 리뷰다.

### 6. 테스트

spec 머리말의 전체 테스트 명령을 한 번 돌린다. 출력의 마지막 부분(통과·실패 수가 보이는 줄)을 `## Verdict` 절에 붙인다. 테스트가 실패하면 실패한 테스트마다 Critical 또는 Important finding이다. 단, 3단계에서 findings.md 머리말에 적은 `- 기존 실패:` 목록에 있는 테스트는 제외한다.

### 7. Verdict

- Critical과 Important가 없으면: `Verdict: ready to merge (<HEAD sha>)`
- 있으면: `Verdict: needs fixes — <Critical·Important 번호 목록>` (예: `Verdict: needs fixes — C1, I2, I3`)

`<HEAD sha>`는 1단계에서 얻은 40자 sha다. Verdict 줄 형식은 이 둘뿐이다.

### 8. findings.md 쓰기

`findings-template.md`의 `---` 선 위까지를 작업 폴더의 `findings.md`로 쓴다. 절 제목과 `Verdict:` 줄 형식은 템플릿 그대로 둔다. spec-implement 수정 모드와 spec-digest가 이 문자열로 파싱한다.

`## Verdict` 절의 마지막 줄에 다음 단계 하나를 쓴다.

- needs fixes: 다음 단계: `/spec-implement <폴더>` (수정 모드. 고칠 항목을 고르려면 `--triage`를 붙인다)
- ready to merge: 다음 단계: `/spec-digest <폴더>`, 그 뒤 프로젝트 규칙대로 PR

`findings.md` 한 파일만 커밋한다. 커밋 메시지는 프로젝트 지시 파일의 형식을 따른다. `Verdict:`의 sha는 이 커밋 이전의 HEAD, 곧 리뷰한 코드의 HEAD이고, 그 뒤에는 findings.md 커밋만 있다.

## 재리뷰 모드

### 1. 회차와 범위

- `## Verdict` 절에 `Rounds: 2/2` 줄이 있으면 남은 항목은 사용자가 판정할 차례다. 리뷰 대신 그 절의 판정과 남은 항목을 보고하고 끝낸다. 마지막 줄은 `다음 단계: /spec-implement <폴더> --triage`다. 사용자가 거기서 판정하면 spec-implement가 그 줄을 지운다. 그 뒤 다시 부르면 라운드 수는 3 이상이 되고 아래 절차를 그대로 따른다.
- 이전 리뷰의 HEAD는 마지막 재리뷰 절의 `- 범위:` 줄 오른쪽 sha, 재리뷰 절이 없으면 첫 줄 제목의 `(<기준 커밋>..<HEAD>)` 오른쪽 sha다.

```bash
git merge-base --is-ancestor <이전 HEAD> HEAD
git log --oneline <이전 HEAD>..HEAD
git diff --stat <이전 HEAD>..HEAD
git diff <이전 HEAD>..HEAD
```

`--is-ancestor`의 종료 코드가 0이 아니면 이력이 다시 쓰인 것이다. 재리뷰하지 않고 그 사실을 보고하고 끝낸다.

회차 R은 findings.md에 있는 `## 재리뷰` 절 전체의 개수에 1을 더한 값이다. 절 제목은 `## 재리뷰 R`이다. R은 라운드 수이기도 하다. 5단계의 `Rounds:` 줄은 이 값으로 정한다.

### 2. 판정할 항목

`## Findings`와 이전 재리뷰 절에서 제목에 `— ADDRESSED`, `— WITHDRAWN`, `— WAIVED`, `— DEFERRED`가 붙지 않은 `#### C<n>`, `#### I<n>`, `#### M<n>` 항목이 대상이다. Minor도 판정하되, Verdict 계산에는 Critical과 Important만 쓴다.

`## 사용자 판정` 표에서 판정이 `무시` 또는 `todo`인 항목은 3단계의 사용자 판정을 먼저 따른다.

나머지 항목마다 progress.md의 `finding <ID>: <sha>` 줄(예: `finding I1: a1b2c3d`)에서 수정 커밋을 찾는다. 줄이 없으면 수정 커밋 칸에 "없음"이라고 쓰고 판정은 코드로 한다.

progress.md에서 그 ID의 마지막 `finding <ID>:` 줄이 `finding <ID>: 반박 — <근거 file:line>`인 항목은 3단계의 반박 판정을 먼저 따른다.

### 3. 항목 판정

**사용자 판정.** `무시`와 `todo`는 고치지 않기로 한 사용자의 결정이다. 심각도와 관계없이 그대로 따르고 다시 다투지 않는다.

- `무시`이면 WAIVED다. 원래 제목 뒤에 `— WAIVED (사용자 판정)`을 붙인다.
- `todo`이면 DEFERRED다. 원래 제목 뒤에 `— DEFERRED (findings-todo.md)`를 붙인다.

`수정`과 `반박`은 결과를 보장하지 않는다. 사용자가 고른 판정이어도 아래대로 코드로 확인한다.

**코드 판정.**

- 지적한 결함이 지금 코드에서 사라졌으면 ADDRESSED다.
- 수정을 시도했지만 결함이 남았으면 NOT ADDRESSED다.
- progress.md에서 그 ID의 마지막 줄이 `finding <ID>: 반박 —`이면 그 줄의 `<근거 file:line>`을 코드로 확인한다.
  - 근거가 맞으면(지적이 틀렸으면) WITHDRAWN이다.
  - 근거가 틀리면(지적이 맞으면) NOT ADDRESSED다. `## 사용자 판정` 표에 그 항목의 `반박` 행이 있으면 지운다. 받아들여지지 않은 반박이 다음 수정 모드에서 되풀이되지 않게 하려는 것이다.
- 근거가 되는 `file:line`을 적는다.

ADDRESSED인 항목은 그 finding의 원래 제목 뒤에 `— ADDRESSED (<수정 커밋 sha>)`를 붙인다. 예: `#### I1 [Missing] 빈 입력 처리 없음 — ADDRESSED (a1b2c3d)`. WITHDRAWN인 항목은 원래 제목 뒤에 `— WITHDRAWN (<근거 file:line>)`을 붙인다. 예: `#### I2 [Misunderstood] 잘못된 검증 — WITHDRAWN (path/to/file.ts:30)`. 제목 외의 기존 내용은 그대로 둔다.

제목에 네 표시 중 하나가 붙은 항목은 이후 회차에서 판정 대상이 아니고, Verdict 계산에서 남은 항목이 아니다.

### 4. 새로 깨뜨린 것

수정 diff(`<이전 HEAD>..HEAD`)가 건드린 코드만 본다. 그 diff가 새로 깨뜨린 것을 재리뷰 절의 `### 새로 깨뜨린 것` 아래에 새 finding으로 덧붙인다. 번호는 파일 전체에서 이어진다. WAIVED나 DEFERRED인 항목과 같은 결함은 새 finding으로 다시 올리지 않는다.

spec 머리말의 전체 테스트 명령을 한 번 돌리고 출력의 마지막 부분을 새 `## Verdict` 절에 붙인다. findings.md 머리말의 `- 기존 실패:` 목록에 있는 테스트가 이번에도 실패해도 finding으로 올리지 않는다.

### 5. 재리뷰 절과 Verdict 쓰기

`findings.md` 끝에 템플릿의 `## 재리뷰 R` 형식으로 절을 덧붙인다. 이 절에는 항목별 ADDRESSED / WITHDRAWN / WAIVED / DEFERRED / NOT ADDRESSED와 새로 깨뜨린 것만 적고 `Verdict:` 줄은 `## Verdict` 절에만 둔다. 기존 절은 그대로 둔다.

`## Verdict` 절이 유일한 현재 판정이다. 재리뷰 때 그 절의 내용을 새 판정으로 교체한다. 다른 스킬이 `## Verdict` 절 하나만 읽으면 되게 하려는 것이다.

- 남은 Critical·Important가 없으면: `Verdict: ready to merge (<HEAD sha>)`
- 남아 있으면: `Verdict: needs fixes — <남은 번호 목록>`
- 남아 있고 라운드 수가 2 이상이면: `needs fixes` 줄 바로 아래에 `Rounds: 2/2 — 남은 항목은 사용자가 판정한다` 한 줄을 덧붙인다. 줄의 문자열은 라운드 수와 관계없이 이것 하나다.

`## Verdict` 절의 마지막 줄에 다음 단계 하나를 쓴다.

- needs fixes이고 `Rounds:` 줄이 없으면: 다음 단계: `/spec-implement <폴더>` (수정 모드. 고칠 항목을 고르려면 `--triage`를 붙인다)
- needs fixes이고 `Rounds:` 줄이 있으면: 다음 단계: `/spec-implement <폴더> --triage` (남은 항목을 사용자가 판정한다)
- ready to merge: 다음 단계: `/spec-digest <폴더>`, 그 뒤 프로젝트 규칙대로 PR

전체 리뷰 모드 8단계처럼 `findings.md` 한 파일만 커밋한다.

## 마무리 보고

- 모드와 회차(R)
- 리뷰 범위(`<시작 sha>..<HEAD sha>`)
- `Verdict:` 줄
- Critical · Important 번호와 한 줄 제목
- WAIVED · DEFERRED 번호와 한 줄 제목(재리뷰 모드에서 있을 때)
- 전체 테스트 결과 한 줄

마지막 줄은 `## Verdict` 절의 다음 단계 줄과 같다.
