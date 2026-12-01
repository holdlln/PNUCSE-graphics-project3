# 스파이더맨 - 웹스윙 시뮬레이션

스타터팩 도시에서 화면 중앙으로 조준해 거미줄을 걸고 돌아다니는 컴퓨터그래픽스 P3 자유 이동 프로토타입입니다.

864×864m 도시에는 주택·상가·고층 타워 420동과 215m 높이의 크라운 타워가 있습니다. 크라운 타워 첨탑 꼭대기에서 분홍빛으로 물든 대로를 바라보며 시작합니다. 외곽에는 정원이 있는 집과 광장이 섞여 있습니다.

프레임이 밀리는 동안 3D 해상도가 자동으로 낮아지고, 안정되면 다시 올라갑니다.

## 실행

선택 트랙은 **three.js (WebGL)** 입니다. Python 3, WebGL 2를 지원하는 데스크톱 브라우저, three.js CDN에 연결할 인터넷이 필요합니다.

저장소 루트에서 다음을 실행하고 [스파이더맨 - 웹스윙 시뮬레이션](http://127.0.0.1:8000/web-swing/)을 여세요. [스타터팩 데모](http://127.0.0.1:8000/web/)도 같은 서버에서 열 수 있습니다.

```powershell
cd W11L1-P3-Starter-Pack/P3-Starter-Pack
python -m http.server 8000 --bind 127.0.0.1
```

## 조작

| 입력 | 동작 |
| --- | --- |
| E 누르고 유지 | 중앙 조준 원이 향한 벽·옥상·지면·도로·소품 표면에 거리 제한 없이 연결 |
| E 놓기 | 연결을 풀고 자유 비행. 충전한 슬링샷은 이때 발사 |
| 줄을 유지하며 Shift | 최대 30m/s로 줄을 감아 부착점 쪽으로 이동. Shift만 놓으면 짧아진 길이로 스윙 |
| E를 유지하며 Q, S | Q로 두 번째 줄을 걸거나 취소. 두 줄을 건 뒤 S로 최대 16m까지 당겨 충전 |
| 공중에서 F 한 번 누르기 | 급강하 시작. E 연결, 벽 킥 또는 착지로 종료 |
| WASD, Space | 이동·공중 조향, 지면이나 옥상에서 점프, 공중에서 벽에 닿으면 벽 킥 |
| 화면 클릭 후 마우스 이동, Esc | 시점 회전, 마우스 잠금 해제 |
| 오른쪽 드래그, 휠, C | 잠금 없이 시점 회전, 확대·축소, 캐릭터 뒤로 카메라 복귀 |
| R, M | 줄을 놓은 뒤 크라운 타워 첨탑으로 복귀, 음소거 |

첨탑에서 **W**로 뛰어내린 뒤 **F**를 한 번 누르고, 높은 벽을 조준해 **E**로 스윙해 보세요. 고도를 확보하려면 **Shift**로 감고, 이어 타려면 **E**를 놓은 뒤 새 표면을 조준해 다시 누릅니다.

양손 웹 슬링샷은 대로 양쪽 빌딩을 이용하면 편합니다. **E**를 누른 상태에서 반대편 빌딩을 조준해 **Q**로 두 번째 줄을 걸고, **S**로 뒤로 당기세요. 화면에 충전량이 표시됩니다. **E**를 놓으면 두 부착점 사이를 향해 발사됩니다. 두 줄 중 하나가 가려지면 두 번째 줄이 풀려 일반 스윙으로 돌아갑니다.

캐릭터 높이에서 중앙 조준 방향으로 표면을 찾습니다. 민트색 원은 연결 가능, 빨간 원은 장애물에 가려 연결 불가, 점선 원은 표면이 없음을 뜻합니다. 스윙 중에는 원이 다음 부착 후보를 표시합니다. 원하는 표면을 조준한 뒤 E를 놓고 다시 누르면 이어 탈 수 있습니다. 브라우저 밖에서 E를 놓았다면 게임으로 돌아와 한 번 눌렀다 놓으면 연결을 풀 수 있습니다.

게임 화면을 클릭하고 **E를 누른 채** 조작하세요. 줄이 연결된 채 빌딩 모서리를 돌면 그 모서리를 타고 꺾입니다. 캐릭터와 이전 지점 사이가 열리면 줄이 다시 펴지고, 처음 부착점은 유지됩니다. 카메라에서 가려진 구간은 옅은 점선으로 표시됩니다.

## 주요 코드

| 파일 | 역할 |
| --- | --- |
| [motion.js](W11L1-P3-Starter-Pack/P3-Starter-Pack/web-swing/motion.js) | 120Hz 이동, 줄 길이, 감기, 슬링샷, 급강하와 충돌 |
| [web-route.js](W11L1-P3-Starter-Pack/P3-Starter-Pack/web-swing/web-route.js) | 건물 모서리 굽힘점, 가시성 그래프, 줄 펴기 |
| [surfaces.js](W11L1-P3-Starter-Pack/P3-Starter-Pack/web-swing/surfaces.js) | 공간 분할로 표면 후보를 좁히고 삼각형 교차로 조준과 가림 판정 |
| [district.js](W11L1-P3-Starter-Pack/P3-Starter-Pack/web-swing/district.js) | 맵, 대로, 주택·상가·타워 배치와 외벽 색상 |
| [architecture.js](W11L1-P3-Starter-Pack/P3-Starter-Pack/web-swing/architecture.js) | 계단형 타워 기하와 저녁 창문 텍스처 |
| [sunset.js](W11L1-P3-Starter-Pack/P3-Starter-Pack/web-swing/sunset.js) | 노을 하늘, 구름과 원경 색 |
| [landmark.js](W11L1-P3-Starter-Pack/P3-Starter-Pack/web-swing/landmark.js) | 크라운 타워의 입면과 첨탑 시작 위치 |
| [city.js](W11L1-P3-Starter-Pack/P3-Starter-Pack/web-swing/city.js) | 도시 로드, 도시 메시 인스턴싱, 렌더링·충돌용 표면 생성 |
| [main.js](W11L1-P3-Starter-Pack/P3-Starter-Pack/web-swing/main.js) | 포인터·키보드, 카메라, 줄과 캐릭터 표현, HUD |

[기획과 참고 자료](docs/web-swing-design.md) · [검증 기록과 출처](docs/web-swing-verification.md)
