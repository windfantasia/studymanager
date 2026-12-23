# 202번 서버 백업

`study-backup`은 실행 중인 StudyManager, Caddy, HAProxy, WordPress, MariaDB 이미지와 Compose 설정, 환경 변수, Caddy 데이터, WordPress 파일을 포함한다. SQLite는 온라인 백업으로, MariaDB는 InnoDB 단일 트랜잭션 덤프로 저장한다. 파일과 DB의 시점은 약간 다를 수 있으니 대규모 업데이트 중에는 실행을 피한다.

## 설정

- 스크립트는 `/usr/local/sbin/study-backup`, 서비스와 타이머는 `/etc/systemd/system/`에 설치한다. NAS 전용 계정에 백업 공유 폴더만 허용한다.
- SMB 공유는 `/mnt/study-nas`에 마운트한다. 자격 증명은 root만 읽을 수 있는 별도 파일에 둔다. 마운트가 없거나 원본이 다르면 작업이 중단된다.
- `/etc/study-backup/backup.env`에 아래 값을 실제 경로로 설정한다. SFTP 사용 시 저장소 경로를 `sftp:호스트별칭:/경로`로 바꾸고 SSH 키 인증을 먼저 확인한다.

```sh
NAS_SOURCE=//NAS/SHARE
RESTIC_REPOSITORY=/mnt/study-nas/study-202
RESTIC_PASSWORD_FILE=/etc/study-backup/key
```

암호화 키는 서버와 별개인 안전한 곳에 복구용 사본을 보관한다. 키가 없으면 복원할 수 없다. 빈 전용 저장소를 처음 만들 때만 `restic init`을 실행한다. 첫 백업과 복원 검사를 마친 후 `systemctl enable --now study-backup.timer`를 실행한다. 한국 시간 매일 03시에 실행한다. 백업과 저장소 검사가 성공하면 study-202 태그가 붙은 백업 중 최근 7개 백업일의 마지막 사본만 하루 하나씩 유지한다. 오래된 스냅샷과 사용하지 않는 데이터는 자동으로 삭제한다.

## 복원 확인

root 전용 빈 디렉터리에서 실행한다. 설정과 DB에는 비밀 정보가 포함되므로 복원 파일을 공개하지 않는다.

```sh
umask 077
set -a
. /etc/study-backup/backup.env
set +a
restic snapshots --tag study-202
restic restore latest --tag study-202 --target ./restore
cd restore
tar xf study-202.tar
sha256sum -c SHA256SUMS
```

실제 복구 시 격리된 환경에서 `docker image load -i images.tar`로 이미지를 불러온다. 설정과 SQLite를 복원하고 빈 WordPress 및 Caddy 볼륨에 해당 tar를 푼다. MariaDB를 먼저 실행한 뒤 wordpress.sql을 가져온다. 로그인과 게시글, 과제를 확인하고 운영 전환한다.
