# Nginx 보안 프록시

두 앱이 같은 Docker 호스트에 있고 별도 호스트에서 Cloudflare Tunnel을 실행하는 구성이다. 기존 배포 파일을 백업하고 예시를 별도 경로에 복사해 수정한다.

- `192.0.2.20`은 앱 서버, `192.0.2.10`은 터널 서버다. `study.example.com`과 `blog.example.com`을 실제 주소로 교체한다. 로그 도구와 타이머 서비스 파일에도 적용한다.
- Compose의 외부 네트워크 이름과 Nginx의 컨테이너 이름을 확인한다. `172.19.0.0/16`은 예시다. 방문자 IP 헤더는 신뢰할 수 있는 Caddy에서만 받도록 범위를 제한한다. 8090은 호스트에 공개하지 않는다.
- WordPress의 XML-RPC가 필요하면 차단 규칙을 먼저 검토한다. 예약 작업은 `wp-internal-cron.service`와 `.timer`를 /etc/systemd/system에 설치하고 아래 명령으로 확인한다.

```sh
sudo systemctl daemon-reload
sudo systemctl start wp-internal-cron.service
sudo systemctl enable --now wp-internal-cron.timer
```

1. WordPress 컨테이너 이름과 wp-config.php의 WORDPRESS_CONFIG_EXTRA 지원 여부를 확인한다. 기존 설정을 유지하며 `define('DISABLE_WP_CRON', true);`를 추가한다. 기존 8080 포트 공개를 제거하고 WordPress 컨테이너를 재생성한다.
2. 프록시 파일을 /docker/security-proxy에 두고 그 위치에서 `docker compose config -q`, `docker compose up -d`, `docker exec security-proxy nginx -t`를 실행한다.
3. studymanager/ 아래의 Caddyfile, HAProxy 설정과 Compose 오버라이드를 앱 배포 폴더에 반영한다. 변경된 설정을 적용하고 두 도메인, 로그인, 게시글 조회와 예약 작업을 확인한다.
4. `sudo install -m755 study-access /usr/local/sbin/study-access`로 로그 도구를 설치한다. 기존 백업 스크립트도 저장소 버전으로 교체하면 프록시 이미지와 설정이 포함된다.

## 접속 기록

`sudo study-access`는 최근 24시간을 집계한다. `sudo study-access --since 1h --events`는 최근 이벤트 최대 50개와 IP를 한국 시간으로 표시한다. 로그인 결과는 HTTP 응답으로 분류하므로 잘못된 형식의 요청도 실패로 집계될 수 있다. 로그에는 IP와 경로가 들어가며 두 서비스 합산 10MB 파일 5개까지 보관한다. 컨테이너 재생성 시 이전 로그는 사라질 수 있다.
