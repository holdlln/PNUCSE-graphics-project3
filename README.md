# 도시 웹 스윙

스타터팩 도시에서 커서 방향으로 거미줄을 걸고 돌아다니는 컴퓨터그래픽스 P3 자유 이동 프로토타입입니다.

## 실행

선택 트랙은 **three.js (WebGL)** 입니다. Python 3, WebGL 2를 지원하는 데스크톱 브라우저, three.js CDN에 연결할 인터넷이 필요합니다.

저장소 루트에서 다음을 실행하고 [도시 웹 스윙](http://127.0.0.1:8000/web-swing/)을 여세요. [스타터팩 데모](http://127.0.0.1:8000/web/)도 같은 서버에서 열 수 있습니다.

```powershell
cd W11L1-P3-Starter-Pack/P3-Starter-Pack
python -m http.server 8000 --bind 127.0.0.1
```

## 조작

| 입력 | 동작 |
| --- | --- |
| E 누르고 유지 | 커서가 향한 벽·옥상·도로·소품 표면에 연결. 빈 하늘에서는 공중에 고정 |
| E 놓기 | 연결을 풀고 현재 속도로 자유 비행 |
| 줄을 유지하며 Shift | 줄을 감아 부착점 쪽으로 이동. Shift만 놓으면 짧아진 길이로 스윙 |
| WASD, Space | 이동·공중 조향, 지면이나 옥상에서 점프 |
| 오른쪽 드래그, 휠, C | 시점 회전, 확대·축소, 캐릭터 뒤로 카메라 복귀 |
| R, M | 줄을 놓은 뒤 시작 옥상으로 복귀, 음소거 |

처음에는 높은 벽이나 하늘을 향해 **E**를 누른 채 옥상 가장자리를 넘어가 보세요. 낙하하며 줄이 팽팽해지면 스윙이 시작됩니다. 고도를 확보하려면 **Shift**로 감고, 이어 타려면 **E**를 놓은 뒤 새 방향을 조준해 다시 누릅니다.

조준점 사이를 건물이 가리면 가까운 건물 면에 먼저 연결합니다. 연결 이후에는 커서 이동과 충돌에도 같은 지점이 유지됩니다. 브라우저 밖에서 E를 놓았다면 게임으로 돌아와 한 번 눌렀다 놓으면 연결을 풀 수 있습니다.

## 주요 코드

| 파일 | 역할 |
| --- | --- |
| [motion.js](W11L1-P3-Starter-Pack/P3-Starter-Pack/web-swing/motion.js) | 120Hz 이동, 중력, 최대 줄 길이, 감기, 벽과 옥상 충돌 |
| [surfaces.js](W11L1-P3-Starter-Pack/P3-Starter-Pack/web-swing/surfaces.js) | 도시 메시 조준, 공중 고정점, 선분 가림 판정 |
| [city.js](W11L1-P3-Starter-Pack/P3-Starter-Pack/web-swing/city.js) | 스타터팩 도시 로드, 상업지구 건물 조정, 시작 옥상 |
| [main.js](W11L1-P3-Starter-Pack/P3-Starter-Pack/web-swing/main.js) | 포인터·키보드, 카메라, 줄과 캐릭터 표현, HUD |

[기획과 참고 자료](docs/web-swing-design.md) · [검증 기록과 출처](docs/web-swing-verification.md)
