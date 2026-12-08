# 마블 판타지아 (Marble Fantasia)

시드로 트랙이 만들어지는 3D 판타지 구슬 레이스. 가상 코인으로 구슬을 응원하고 베팅합니다. 코인은 게임 안에서만 쓰이는 가상 코인입니다.

플레이: https://sigco3111.github.io/marble-fantasia/

| 메뉴 | 베팅 | 레이스(성) | 레이스(용의 동굴) |
|---|---|---|---|
| ![menu](docs/menu.png) | ![bet](docs/bet.png) | ![castle](docs/race-castle.png) | ![dragon](docs/race-dragon.png) |

## 특징
- 시드 기반 절차 생성 트랙. 같은 시드는 항상 같은 트랙이고, 시드를 비우면 랜덤 시드를 만들어 보여 줍니다. URL 공유 가능 (`?seed=ABC123`).
- 4개 세계 (왕국의 성, 마법 숲, 수정 동굴, 용의 동굴). 테마는 게임/트랙 로직과 분리되어 교체할 수 있습니다.
- 구슬 8~20개, 응원(코인 베팅), 응원 버튼, 카메라 3종(내 구슬/선두/전체), 확대/축소(핀치, 휠, +/- 버튼).
- three.js + Rapier 물리(고정 스텝), 화질 3단계와 자동 화질 조절, 모바일 우선 UI.
- 헤드리스 검증: `npm run validate` (여러 시드 x 20개 구슬 완주 확인).

## 실행
```
npm install
npm run dev
npm run build
```

## 에셋과 크레딧
자세한 목록은 [CREDITS.md](CREDITS.md) 참고. 대부분 CC0 에셋(Kenney, rubberduck, AntumDeluge, Poly Haven)이며 코드는 직접 작성했습니다. luxipux/advent-of-slop-06-goldbergs-toy-factory는 영감만 받았고 코드는 복사하지 않았습니다.

- 배경: 기본은 복셀 디오라마. 주소에 `?bg=hdri` 를 붙이면 성 테마가 HDRI 하늘 배경으로 보입니다.
