# Cloudflare Pages + Google AdSense 배포 및 수익화 가이드

이 문서는 **OnionKimchi Labs Zero-Server Static Web Tools Hub**를 **Cloudflare Pages 무료 티어(Free Tier)**에 배포하고, **커스텀 도메인 연결 및 Google AdSense 승인/활성화**까지 완료하는 실전 절차를 정리한 가이드입니다.

> **핵심 장점:**
> - **완전 정적 HTML5 + Vanilla ES Modules** 구조 (`node_modules` 없음, 빌드 시간 0초, 서버 유지비 0원)
> - **Cloudflare Pages 무료 티어**는 상업적 웹사이트 및 Google AdSense 배너 수익화를 허용합니다.
> - **100% 브라우저 로컬 처리** 구조이므로 민감한 사용자 데이터를 서버에 저장하지 않아 개인정보 리스크가 극도로 낮습니다.

---

## 1단계: 로컬 단위 테스트 검증 (배포 전 필수)

`web-tools-hub` 폴더에서 Node.js 내장 테스트 러너로 6개 툴 엔진과 HTML 링크 무결성을 확인합니다. (`npm install` 불필요)

```bash
cd web-tools-hub
node --test
```

모든 테스트가 `fail 0`으로 통과하면 배포 준비가 완료된 것입니다.

---

## 2단계: Git 저장소 푸시 (GitHub / GitLab)

독립 저장소로 올리거나 모노레포의 서브 디렉터리(`multi-market/web-tools-hub`)로 푸시할 수 있습니다.

```bash
# 새 독립 저장소로 배포하는 경우
cd web-tools-hub
git init
git add .
git commit -m "Launch OnionKimchi Labs Zero-Server Web Tools Hub (6 client-side tools)"
git branch -M main
git remote add origin https://github.com/<YOUR_ORG>/onionkimchi-web-tools-hub.git
git push -u origin main
```

---

## 3단계: Cloudflare Pages 연결 (Free Tier)

1. [Cloudflare Dashboard](https://dash.cloudflare.com/) 로그인 → 좌측 메뉴 **Workers & Pages** → **Create** → **Pages** → **Connect to Git** 선택.
2. 위에서 푸시한 GitHub 저장소를 선택합니다.
3. **Build settings (중요 — 빌드 과정 없음!)**:
   - **Framework preset**: `None`
   - **Build command**: *(비워 두기 / Leave blank)*
   - **Build output directory**: `/` *(모노레포 그대로 연결했다면 `multi-market/web-tools-hub`)*
   - **Root directory**: *(모노레포 사용 시 `multi-market/web-tools-hub`, 독립 저장소면 비워 두기)*
4. **Save and Deploy** 클릭 → 수 초 안에 `https://<project>.pages.dev` 미리보기 주소로 즉시 배포됩니다.

*(선택) CLI로 즉시 배포하려면 Cloudflare Wrangler 사용:*

```bash
npx wrangler pages deploy . --project-name=onionkimchi-web-tools-hub
```

---

## 4단계: 커스텀 도메인 연결 (AdSense 승인 필수 조건!)

> **중요:** Google AdSense는 기본적으로 `*.pages.dev` 같은 공용 서브도메인의 직접 승인을 거부하거나 최상위 도메인 소유권 확인을 요구합니다. 반드시 **본인 소유의 커스텀 도메인** (예: `tools.onionkimchilabs.com` 또는 `onionkimchilabs.com`)을 연결해야 합니다.

1. Cloudflare Registrar / Namecheap / Porkbun 등에서 도메인 구매 후 Cloudflare DNS에 연결.
2. Cloudflare Pages 프로젝트 → **Custom domains** → **Set up a custom domain** 클릭.
3. 예: `tools.onionkimchilabs.com` (또는 루트 도메인) 입력 → 자동 CNAME 및 SSL/TLS 인증서 발급 완료.
4. 실제 도메인이 확정되면 아래 파일의 예시 URL(`https://tools.onionkimchilabs.com`)을 실제 도메인으로 일괄 치환 후 `git push`:
   - `src/config.js` (`SITE_CONFIG.siteUrl`, `contactEmail`)
   - `robots.txt` (`Sitemap:` URL)
   - `sitemap.xml` (`<loc>` URLs)
   - 각 HTML 파일의 `<link rel="canonical" ...>`
5. [Google Search Console](https://search.google.com/search-console)에 커스텀 도메인을 등록하고 `https://<your-domain>/sitemap.xml` 제출.

---

## 5단계: Google AdSense 신청 및 활성화

### 5-1. 신청 전 체크리스트 (AdSense "Low-Value Content" 심사 통과용)
- [x] 커스텀 도메인 + HTTPS 정상 작동 (`*.pages.dev` 아님)
- [x] 필수 정책/신뢰 페이지 공개: `/about.html`, `/privacy.html`, `/terms.html`, `/contact.html`
- [x] 6개 툴 페이지 각각에 독창적인 기술 가이드 + FAQ 텍스트 포함
- [x] `robots.txt`, `sitemap.xml`, `ads.txt` 정상 응답 확인
- [x] 광고 승인 전에는 깨진 광고 스크립트가 로드되지 않도록 안전하게 비활성화(`enabled: false`)

### 5-2. AdSense 신청
1. [Google AdSense](https://www.google.com/adsense/)에 가입 후 **Sites → Add site**에 커스텀 도메인 입력.
2. 소유권 확인용 메타 태그 또는 `ads.txt` 안내에 따라 게시자 ID(`ca-pub-...`) 확인.
3. 승인 대기 (보통 3일~2주 소요).

### 5-3. 승인 후 단 2개 파일만 수정해서 즉시 수익화 ON!

1. **`ads.txt`** 수정 (`ca-` 접두사를 제외한 `pub-` ID 입력):
   ```text
   google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0
   ```

2. **`src/config.js`** 수정 (`enabled: true`, 실제 `publisherId` 및 AdSense 대시보드에서 만든 디스플레이 광고 슬롯 ID 입력):
   ```js
   export const ADSENSE_CONFIG = {
     enabled: true,
     publisherId: 'ca-pub-1234567890123456',
     slots: {
       topBanner: '1234567890',
       midContent: '2345678901',
       bottomBanner: '3456789012'
     }
   };
   ```

3. 변경 사항 커밋 및 푸시:
   ```bash
   git add ads.txt src/config.js
   git commit -m "Enable Google AdSense publisher ID and ad slots"
   git push
   ```

푸시 후 Cloudflare Pages가 자동 재배포되면 `src/ui.js`가 자동으로 AdSense 스크립트와 모든 예약된 광고 슬롯(`data-ad-slot`)을 활성화합니다!
