# 스파이더맨 - 웹스윙 시뮬레이션

스타터팩 도시에서 화면 중앙으로 조준해 거미줄을 걸고 돌아다니는 컴퓨터그래픽스 P3 자유 이동 프로토타입입니다.

1088×1088m 도심에는 높이 38~104m의 건물 420동과 215m 높이의 크라운 타워가 있습니다. 폭 14m 도로를 따라 밝은 석재 오피스, 벽돌 건물, 청회색 유리 타워와 높이가 다른 쌍둥이 빌딩이 이어집니다. 도심 북쪽 끝의 크라운 타워 첨탑에서 강을 정면으로 바라보며 시작합니다. 도심을 가로지르면 짙은 주황빛 노을이 비치는 강과 현수교에 닿습니다.

프레임이 밀리는 동안 3D 해상도가 자동으로 낮아지고, 안정되면 다시 올라갑니다.

## 실행

선택 트랙은 **three.js (WebGL 2)** 입니다. WebGL 2를 지원하는 데스크톱 브라우저에서 [GitHub Pages로 바로 실행](https://holdlln.github.io/PNUCSE-graphics-project3/web-swing/)할 수 있습니다. 소스 코드와 변경 기록은 [GitHub 프로젝트 저장소](https://github.com/holdlln/PNUCSE-graphics-project3)에서 확인할 수 있습니다.

로컬 실행에는 Python 3과 three.js CDN에 연결할 인터넷이 필요합니다. 저장소 루트에서 다음을 실행하고 [웹스윙 시뮬레이터](http://127.0.0.1:8000/web-swing/)를 여세요. [스타터팩 데모](http://127.0.0.1:8000/web/)도 같은 서버에서 열 수 있습니다.

```powershell
cd W11L1-P3-Starter-Pack/P3-Starter-Pack
python -m http.server 8000 --bind 127.0.0.1
```

## 조작

| 입력 | 동작 |
| --- | --- |
| 화면 클릭 | 마우스를 게임에 잠금. 잠기기 전에는 줄이 발사되지 않음 |
| 왼쪽 버튼 누르고 유지 | 중앙 조준 원이 향한 벽·옥상·지면·도로·소품 표면에 거리 제한 없이 연결 |
| 왼쪽 버튼 놓기 | 연결을 풀고 자유 비행. 충전한 슬링샷은 이때 발사. Esc로 잠금을 풀어도 줄이 풀림 |
| 줄을 유지하며 Shift | 최대 30m/s로 줄을 감아 부착점 쪽으로 이동. Shift만 놓으면 짧아진 길이로 스윙 |
| 왼쪽 버튼을 유지하며 Q, S | Q로 두 번째 줄을 걸거나 취소. 두 줄을 건 뒤 S로 최대 16m까지 당겨 충전 |
| 공중에서 F 한 번 누르기 | 급강하 시작. 줄 연결, 벽 킥 또는 착지로 종료 |
| WASD, Space | 이동·공중 조향, 지면이나 옥상에서 점프, 공중에서 벽에 닿으면 벽 킥 |
| 잠긴 상태에서 마우스 이동, Esc | 시점 회전, 마우스 잠금 해제 |
| 오른쪽 드래그, 휠, C | 잠금 없이 시점 회전, 확대·축소, 캐릭터 뒤로 카메라 복귀 |
| R, M | 줄을 놓은 뒤 크라운 타워 첨탑으로 복귀, 게임 효과음 음소거 |
| V | 기본 시점과 액션뷰 전환. 액션뷰는 어깨 너머 낮은 시점에서 스윙 방향으로 기울고, 마우스를 놓으면 진행 방향 뒤로 돌아가며, 발사·벽 킥·착지 때 흔들립니다 |

첨탑에서 **W**로 뛰어내린 뒤 **F**를 한 번 누르고, 높은 벽을 조준해 **왼쪽 버튼**으로 스윙해 보세요. 고도를 확보하려면 **Shift**로 감고, 이어 타려면 버튼을 놓은 뒤 새 표면을 조준해 다시 누릅니다.

양손 웹 슬링샷은 대로 양쪽 빌딩을 이용하면 편합니다. **왼쪽 버튼**을 누른 상태에서 반대편 빌딩을 조준해 **Q**로 두 번째 줄을 걸고, **S**로 뒤로 당기세요. 화면에 충전량이 표시됩니다. 버튼을 놓으면 두 부착점 사이를 향해 발사됩니다. 두 줄 중 하나가 가려지면 두 번째 줄이 풀려 일반 스윙으로 돌아갑니다.

캐릭터 높이에서 중앙 조준 방향으로 표면을 찾습니다. 민트색 원은 연결 가능, 빨간 원은 장애물에 가려 연결 불가, 점선 원은 표면이 없음을 뜻합니다. 스윙 중에는 원이 다음 부착 후보를 표시합니다. 원하는 표면을 조준한 뒤 버튼을 놓고 다시 누르면 이어 탈 수 있습니다. 창 밖으로 초점이 나가거나 마우스 잠금이 풀리면 줄도 함께 풀립니다.

게임 화면을 클릭해 마우스를 잠근 뒤 **왼쪽 버튼을 누른 채** 조작하세요. 줄이 연결된 채 빌딩 모서리를 돌면 그 모서리를 타고 꺾입니다. 캐릭터와 이전 지점 사이가 열리면 줄이 다시 펴지고, 처음 부착점은 유지됩니다. 카메라에서 가려진 구간은 옅은 점선으로 표시됩니다.

대로 끝의 진입로를 오르면 지상보다 8m 높은 다리 상판에 닿습니다. 다리 위 금빛 화살표에 서서 양쪽 교각의 금빛 판에 **왼쪽 버튼**과 **Q**로 차례로 줄을 거세요. **S**로 뒤로 당기고 버튼을 놓으면 다리를 따라 발사됩니다. 맞은편에서도 반대 방향으로 이용할 수 있습니다. 강물에 닿으면 첨탑으로 돌아옵니다.

오른쪽 상단 Spotify 플레이어에서 **Sunflower**를 재생할 수 있습니다. 마우스가 게임에 잠긴 상태라면 **Esc**를 누른 뒤 플레이어를 클릭하세요. Spotify 재생과 일시정지는 플레이어에서 조작합니다. [Post Malone & Swae Lee · Sunflower](https://open.spotify.com/track/3KkXRkHbMCARz0aVfEt68P)

## 주요 코드

| 파일 | 역할 |
| --- | --- |
| [motion.js](W11L1-P3-Starter-Pack/P3-Starter-Pack/web-swing/motion.js) | 120Hz 이동, 줄 길이, 감기, 슬링샷, 급강하와 충돌 |
| [web-route.js](W11L1-P3-Starter-Pack/P3-Starter-Pack/web-swing/web-route.js) | 건물 모서리 굽힘점, 가시성 그래프, 줄 펴기 |
| [surfaces.js](W11L1-P3-Starter-Pack/P3-Starter-Pack/web-swing/surfaces.js) | 공간 분할로 표면 후보를 좁히고 삼각형 교차로 조준과 가림 판정 |
| [district.js](W11L1-P3-Starter-Pack/P3-Starter-Pack/web-swing/district.js) | 블록과 대로, 중고층 건물의 폭·깊이·높이·입면 배치 |
| [architecture.js](W11L1-P3-Starter-Pack/P3-Starter-Pack/web-swing/architecture.js) | 9종의 건물 기하, 층별 충돌 경계, 외벽과 저녁 창문 텍스처 |
| [sunset.js](W11L1-P3-Starter-Pack/P3-Starter-Pack/web-swing/sunset.js) | 노을 하늘, 구름과 원경 색 |
| [waterfront.js](W11L1-P3-Starter-Pack/P3-Starter-Pack/web-swing/waterfront.js) | 물결과 태양 반사 셰이더, 현수교 기하와 양쪽 강변 |
| [landmark.js](W11L1-P3-Starter-Pack/P3-Starter-Pack/web-swing/landmark.js) | 크라운 타워의 입면과 첨탑 시작 위치 |
| [city.js](W11L1-P3-Starter-Pack/P3-Starter-Pack/web-swing/city.js) | 도시 로드, 도시 메시 인스턴싱, 렌더링·충돌용 표면 생성 |
| [main.js](W11L1-P3-Starter-Pack/P3-Starter-Pack/web-swing/main.js) | 포인터·키보드, 카메라, 줄과 캐릭터 표현, HUD |

[기획과 참고 자료](docs/web-swing-design.md) · [검증 기록과 출처](docs/web-swing-verification.md)
