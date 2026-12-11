# 🍊 땅끝농원 강우원 컨트롤 타워

강우원 님(땅끝농원)의 개인 비서 대시보드입니다. GitHub Pages로 열리며 검색엔진에는 나오지 않습니다.

- 주소: https://kt25753580.github.io/control-tower/
- 화면 파일: `index.html`, `assets/styles.css`, `assets/app.js`
- 자료 파일: `data.json` 하나만 새로 올리면 화면이 바뀝니다(입장 후 자동으로 다시 읽습니다).

## data.json 구조

`data.json`의 키 이름을 바꾸면 화면이 비어 보입니다. **키는 그대로 두고 값만 바꿉니다.**

```jsonc
{
  "updatedAt": "2026-12-11T21:05:00+09:00",   // ISO 시각 (한국 시간)
  "updatedLabel": "2026년 12월 11일 (금) 밤 9시 5분", // 화면 아래에 그대로 나오는 문구
  "owner": { "name": "강우원", "farm": "땅끝농원" },

  "weather": {
    "place": "해남군 송지면",
    "observedAt": "2026-12-11T20:50:00+09:00",
    "now":   { "temp": 7, "feels": 3, "condition": "구름 많음", "icon": "☁️",
               "humidity": 76, "wind": 15, "windDir": "북" },
    "today": { "date": "2026-12-11", "high": 10, "low": 7, "condition": "구름 많음",
               "icon": "☁️", "precip": 0, "sunrise": "07:29", "sunset": "17:23" },
    "air":   { "station": "해남읍", "observedAt": "…", "pm10": 31, "pm10Grade": "보통",
               "pm25": 21, "pm25Grade": "보통" },
    "days": [ { "date": "2026-12-11", "weekday": "금", "condition": "구름 많음",
                "icon": "☁️", "high": 10, "low": 7, "precip": 0 } ],   // 앞에서 7일을 씁니다
    "attribution": { "weatherLabel": "Weather", "weatherUrl": "…",
                     "airLabel": "AirKorea · 한국환경공단", "airUrl": "…" }
  },

  "calendar": {
    "rangeLabel": "12월 11일 ~ 12월 24일",
    "items": [ { "date": "2026-12-11", "start": "19:00", "end": "21:00",
                 "title": "해수다 모임", "note": "" } ]
  },

  "drive": {
    "items": [ { "name": "💚해수다 2026년 출석부💚", "type": "시트",
                 "modified": "2026-12-08", "modifiedLabel": "12월 8일", "url": "https://…" } ]
  },

  "todos": [ { "id": "haesuda-friday", "group": "이번 주", "title": "해수다 모임",
               "detail": "…", "due": "2026-12-11", "tag": "모임" } ]
}
```

- `type`은 `시트` · `문서` · `폴더` · `영상` 중 하나입니다(아이콘이 달라집니다).
- `days[].icon`은 ☀️ ⛅ ☁️ 🌦️ 🌧️ ❄️ 처럼 이모지를 씁니다.
- `todos[].due`가 있으면 `오늘` · `D-13` 같은 표시가 날짜에서 자동으로 계산됩니다(비우면 `null`).
- 화면의 체크 표시는 보는 기기의 브라우저에만 저장되므로 `data.json`에 쓰지 않습니다.

## 지켜야 할 것

- 공개 저장소입니다. 전화번호, 집 주소, 계좌번호, 사업자등록번호, 메일 본문, 그 밖의 민감한 값은 넣지 않습니다.
- 일정 제목·시간, 드라이브 문서 이름과 링크(구글 로그인 필요), 날씨, 일반적인 할 일 메모까지만 담습니다.
- 자료를 고친 뒤에는 `git add data.json && git commit -m "chore: update dashboard data" && git push`로 올립니다.
