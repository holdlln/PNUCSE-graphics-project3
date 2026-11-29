# 도시 웹 스윙

스타터팩 도시의 벽과 옥상에 거미줄을 걸고 돌아다니는 컴퓨터그래픽스 P3 자유 이동 프로토타입입니다.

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
| 왼쪽 버튼 누르기 | 조준점의 **연결 가능** 표시에서 줄을 걸기 |
| 왼쪽 버튼 놓기 | 현재 속도를 이어받아 자유 비행 |
| 줄을 유지하며 Shift | 줄을 감아 부착점 쪽으로 이동. Shift만 놓으면 짧아진 길이로 스윙 |
| WASD, Space | 이동·공중 조향, 지면이나 옥상에서 점프 |
| 오른쪽 드래그, 휠, C | 시점 회전, 확대·축소, 캐릭터 뒤로 카메라 복귀 |
| R, M | 시작 옥상으로 복귀, 음소거 |

처음에는 앞쪽 높은 건물 외벽에 줄을 걸고, 버튼을 유지한 채 옥상 가장자리를 향해 달려 보세요. 낙하하며 줄이 팽팽해지면 스윙이 시작됩니다. 고도를 더 확보하려면 벽의 높은 곳에 줄을 걸고 감아 보세요. 더 빠르게 이어 타려면 버튼을 놓은 뒤 다른 벽면에 조준점을 옮겨 다시 누릅니다.

## 주요 코드

| 파일 | 역할 |
| --- | --- |
| [motion.js](W11L1-P3-Starter-Pack/P3-Starter-Pack/web-swing/motion.js) | 120Hz 이동, 중력, 최대 줄 길이, 감기, 벽과 옥상 충돌 |
| [surfaces.js](W11L1-P3-Starter-Pack/P3-Starter-Pack/web-swing/surfaces.js) | 실제 건물 삼각형의 조준과 선분 가림 판정 |
| [city.js](W11L1-P3-Starter-Pack/P3-Starter-Pack/web-swing/city.js) | 스타터팩 도시 로드, 상업지구 건물 조정, 시작 옥상 |
| [main.js](W11L1-P3-Starter-Pack/P3-Starter-Pack/web-swing/main.js) | 포인터·키보드, 카메라, 줄과 캐릭터 표현, HUD |

[기획과 참고 자료](docs/web-swing-design.md) · [검증 기록과 출처](docs/web-swing-verification.md)
