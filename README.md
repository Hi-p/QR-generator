# QR 코드 생성기

HTML, CSS, Vanilla JavaScript로 만든 브라우저 기반 QR 코드 생성기입니다. 별도 빌드 과정 없이 GitHub Pages 같은 정적 호스팅에 바로 배포할 수 있습니다.

## 주요 기능

- 텍스트 / URL QR 생성
- Wi-Fi QR 생성
- 이메일 QR 생성
- 전화번호 QR 생성
- 명함 vCard QR 생성
- QR 코드 실시간 생성
- QR 코드 크기, 여백, 전경색, 배경색 변경
- 오류 정정 레벨 선택
- 모듈 스타일 선택: 사각형, 라운드, 도트
- 로고 이미지 삽입 및 크기 조절
- SVG / PNG 다운로드
- QR 이미지를 PNG로 클립보드 복사
- QR 코드 이미지 업로드 후 내용 읽기
- 다크모드

## 바로 사용하기

GitHub Pages 배포를 켠 뒤 아래 주소로 접속하면 됩니다.

```text
https://hi-p.github.io/QR-generator/
```

## 로컬에서 실행하기

### 저장소 클론

```bash
git clone https://github.com/Hi-p/QR-generator.git
cd QR-generator
```

### 로컬 서버 실행 권장

클립보드 복사, QR 이미지 스캔/읽기 같은 브라우저 권한 기능은 `index.html` 파일을 직접 여는 것보다 로컬 서버에서 더 안정적으로 동작합니다.

```bash
python3 -m http.server 5173
```

그 다음 브라우저에서 아래 주소로 접속합니다.

```text
http://127.0.0.1:5173/
```

### 파일로 바로 실행

브라우저에서 `index.html` 파일을 직접 열어도 기본 QR 생성, 색상 변경, SVG/PNG 다운로드 기능은 사용할 수 있습니다.

## GitHub Pages 배포

1. GitHub 저장소에서 `Settings`로 이동합니다.
2. 왼쪽 메뉴에서 `Pages`를 선택합니다.
3. `Build and deployment`의 `Source`를 `Deploy from a branch`로 선택합니다.
4. `Branch`를 `main`, 폴더를 `/ (root)`로 선택하고 저장합니다.
5. 잠시 후 아래 주소로 접속합니다.

```text
https://hi-p.github.io/QR-generator/
```

## 배포 후 업데이트

코드를 수정한 뒤 아래 명령으로 GitHub에 올리면 GitHub Pages가 자동으로 다시 배포합니다.

```bash
git add .
git commit -m "Update QR generator"
git push
```

## 사용 방법

1. `QR 유형`에서 텍스트/URL, Wi-Fi, 이메일, 전화번호, vCard 중 하나를 선택합니다.
2. 선택한 유형에 맞는 정보를 입력합니다.
3. 크기, 여백, 오류 정정 레벨, 색상, 모듈 스타일을 조정합니다.
4. 필요하면 로고 이미지를 업로드합니다.
5. `SVG 저장`, `PNG 저장`, `이미지 복사` 중 원하는 방식으로 내보냅니다.
6. QR 이미지를 읽고 싶으면 `QR 코드 스캔/읽기` 영역에서 이미지 파일을 업로드합니다.

## 브라우저 호환성

- 최신 Chrome / Edge / Safari / Firefox 권장
- `이미지 복사`는 브라우저의 `Clipboard API` 지원과 권한이 필요합니다.
- `QR 코드 스캔/읽기`는 `BarcodeDetector API`를 지원하는 브라우저에서 동작합니다. Chrome 계열 브라우저가 가장 안정적입니다.

## 파일 구성

- `index.html`: 화면 구조
- `styles.css`: UI 디자인, 반응형 레이아웃, 다크모드
- `app.js`: QR 생성 로직, 다운로드, 복사, 스캔, 입력 모드 처리
