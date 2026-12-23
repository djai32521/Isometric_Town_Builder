# 🏘️ 아이소메트릭 타운 빌더 (Isometric Town Builder)

> **Google AI Studio · Gemini API**로 만든 무료 2:1 아이소메트릭 픽셀아트 마을 건설 게임
> 초원·숲·사막·설원·호수·바위산이 섞인 지도에 길을 내고 집·농장·제재소·시장을 지어 마을을 키우세요. 지도와 목표는 Gemini가 테마에 맞게 만들고, AI 고문이 조언과 사건을 내려 줍니다.

**🔗 바로 플레이:** https://djai32521.github.io/Isometric_Town_Builder/
**🧪 데모 모드(API 키 없이 모든 AI 기능 체험):** https://djai32521.github.io/Isometric_Town_Builder/?demo

![아이소메트릭 타운 빌더 게임 화면](docs/game_ko.png)

## 주요 기능

| 기능 | 설명 |
|---|---|
| 🧱 2:1 픽셀아트 | 32×16 픽셀 마름모 타일, 이미지 파일 없이 캔버스에 한 픽셀씩 그린 집·농장·시계탑·나무·바위산 |
| 🌍 6가지 바이옴 | 초원·숲·사막·설원·호수·바위산을 노이즈(고도·기온·습도)로 배치, 강이 흐르는 지도 |
| 🏗️ 11가지 건물 | 길·집·농장·제재소·우물·시장·공원·광산·선착장·시계탑·철거. 위치 보너스(숲 옆 제재소, 물가 농장, 바위산 광산, 시장 주변 집) |
| ⏳ 하루 6초 경제 | 매일 생산·식량 소비·인구 증가, 식량이 모자라면 주민이 떠나요. 길 위를 걷는 주민, 굴뚝 연기 |
| 🤖 AI 지도 생성 | 테마를 적으면 Gemini가 마을 이름·소개·바이옴 비율·강·시작 자원·목표 3개를 **구조화 출력(JSON)**으로 생성 → 지도 생성기와 승리 조건에 그대로 사용 |
| 🧙 AI 고문 | 현재 마을 상태를 Gemini에 보내면 구체적인 조언 + 사건(축제·상인·폭풍·이주민·풍년·화재)과 자원 변화량을 돌려주고 즉시 반영 |
| 🕹️ 조작 | 마우스(클릭 건설·우클릭 철거·드래그·휠) / 키보드(방향키, 숫자 1~0 건물 선택, X 철거) / 터치(탭·드래그·핀치) |
| 🔊 효과음 | 음원 파일 없이 WebAudio로 합성 |
| 🌐 한국어 / English | 기본 한국어, 상단 버튼으로 전환 (`?lang=en`) |
| 🔒 개인정보 | 서버 없음. API 키는 브라우저 localStorage에만 저장 |

## 사용 방법

1. 키 없이도 기본 지도 '버들골'에서 **🏗️ 건설 시작**.
2. AI 기능을 쓰려면 [Google AI Studio](https://aistudio.google.com/apikey)에서 **Get API key → Create API key**로 무료 키를 발급합니다.
3. 오른쪽 위 **API 키** 버튼에 붙여넣고 모델을 고릅니다. (기본 `gemini-4-neon` · 최고 성능 `gemini-4-carbon` · 가벼운 `gemini-helium` · 직접 입력)
4. 테마를 적고 **✨ AI로 지도 만들기** → 건설 중 **🧙 고문 호출**.

## 핵심 코드 — 2:1 아이소메트릭 좌표

```js
// 타일 (i, j) → 화면 좌표 (마름모 폭 32px, 높이 16px)
const tc = (i, j) => [OX + (i - j) * 16, OY + (i + j) * 8 + 8];
// 화면 → 타일 (역변환)
const a = (x - OX) / 16, b = (y - OY - 8) / 8;
const i = Math.round((a + b) / 2), j = Math.round((b - a) / 2);
// 그리기 순서: i + j 가 작은(뒤쪽) 타일부터 → 앞의 건물이 뒤를 자연스럽게 가림
```

## 로컬 실행

빌드 과정이 없는 순수 HTML/CSS/JS 앱입니다. ES 모듈을 쓰므로 `file://`로 열지 말고 로컬 서버로 실행하세요.

```bash
git clone https://github.com/djai32521/Isometric_Town_Builder.git
cd Isometric_Town_Builder
npx serve .        # 또는 python -m http.server 8080
```

## 파일 구조

```
index.html   화면 구조 + SEO 메타태그 + JSON-LD
app.js       지도 생성(노이즈·바이옴), 픽셀아트 렌더러, 건설·경제 규칙, Gemini(지도 생성·고문)
core.js      공통: 한/영 문구, Gemini REST 호출, API 키 대화상자(모델 선택), WebAudio 효과음
i18n.js      한국어/영어 문구 + 기본 지도 + 데모 데이터
styles.css   레트로 픽셀 UI (반응형)
```

## 시리즈: AI Studio 게임 31선

8번째 게임입니다. 전체 목록과 다른 게임은 블로그와 [GitHub 프로필](https://github.com/djai32521)에서 확인하세요.

## 라이선스

MIT

---

### English

**Isometric Town Builder** — a free 2:1 isometric pixel-art town builder made with Google AI Studio (Gemini API). Lay roads and build houses, farms, lumber mills, markets, docks and a clock tower on a map mixing grassland, forest, desert, snow, lakes and rocky hills. Placement matters (mills by forests, farms by water, mines on rocks). Enter a theme and Gemini creates the map — biome weights, river, starting resources and three goals — as structured JSON; the AI advisor reviews your town and triggers events that change your resources. Playable without an API key; `?demo` shows every AI feature with pre-generated results. Default model `gemini-4-neon`. Korean by default, English via the top-right toggle.
