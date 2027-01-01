#!/usr/bin/env bash
set -Eeuo pipefail

usage() {
    cat <<'HELP'
Использование: deploy.sh [--letsencrypt [--www]]
  Без параметров    Обновить приложение, сохранив текущие настройки HTTPS.
  --letsencrypt     Включить HTTPS для amgdl.ru через Let's Encrypt.
  --www             Добавить HTTPS и редирект с www.amgdl.ru на amgdl.ru.
HELP
}

tls=false
www=false
for arg in "$@"; do
    case "$arg" in
        --letsencrypt) tls=true ;;
        --www) www=true ;;
        -h|--help) usage; exit 0 ;;
        *) usage >&2; exit 2 ;;
    esac
done
if $www && ! $tls; then
    usage >&2
    exit 2
fi

repo=https://github.com/iF-22/amgdl.ru.git
state=/opt/amgdl
unset APP_IMAGE SMTP_IMAGE HTTP_PORT HTTPS_PORT COMPOSE_FILE
mkdir -p "$state"
exec 9>"$state/deploy.lock"
flock -n 9 || { echo "Уже идёт деплой." >&2; exit 1; }
docker info >/dev/null
docker compose version

previous=$(readlink -f "$state/current")
if [[ -f "$previous/compose.override.yaml" ]]; then
    tls=true
    if grep -q '^www\.amgdl\.ru {' "$previous/Caddyfile"; then
        www=true
    fi
fi

release=$(mktemp -d "$state/release.XXXXXXXX")
image=
smtp_image=
cleanup() {
    if [[ $(readlink -f "$state/current") != "$release" ]]; then
        if [[ -n "$image" ]]; then
            docker image rm "$image" >/dev/null 2>&1 || true
        fi
        if [[ -n "$smtp_image" ]]; then
            docker image rm "$smtp_image" >/dev/null 2>&1 || true
        fi
        rm -rf -- "$release"
    fi
}
trap cleanup EXIT

git clone --depth 1 --branch main --single-branch "$repo" "$release/src"
cd "$release/src"
revision=$(git rev-parse HEAD)
image="amgdl:$revision-${release##*.}"
smtp_image="amgdl-smtp:$revision-${release##*.}"
docker build --pull --label "org.opencontainers.image.revision=$revision" -t "$image" .
docker build --pull --label "org.opencontainers.image.revision=$revision" -t "$smtp_image" ./smtp
cp compose.yaml deploy.sh "$release/"
printf 'APP_IMAGE=%s\nSMTP_IMAGE=%s\n' "$image" "$smtp_image" > "$release/.env"
if $tls; then
    cp compose.https.yaml "$release/compose.override.yaml"
    cp Caddyfile "$release/"
    if $www; then
        cat >> "$release/Caddyfile" <<'CADDY'

www.amgdl.ru {
	redir https://amgdl.ru{uri} permanent
}
CADDY
    fi
fi
cd "$state"
rm -rf -- "$release/src"

compose() {
    local directory=$1
    shift
    local env_files=()
    if [[ -f "$state/.env" ]]; then
        env_files+=(--env-file "$state/.env")
    fi
    env_files+=(--env-file "$directory/.env")
    docker compose -p amgdl --project-directory "$directory" "${env_files[@]}" "$@"
}

compose "$release" config --quiet
if $tls; then
    compose "$release" run --rm --no-deps caddy caddy validate --config /etc/caddy/Caddyfile
fi

probe() {
    local options=(-fsS --noproxy '*' --max-time 5 --retry 40 --retry-delay 3 --retry-max-time 120 --retry-all-errors)
    if $tls; then
        curl "${options[@]}" --resolve amgdl.ru:443:127.0.0.1 https://amgdl.ru/health | grep -qx Healthy || return 1
        if $www; then
            curl "${options[@]}" --resolve www.amgdl.ru:443:127.0.0.1 -o /dev/null \
                -w '%{redirect_url}\n' https://www.amgdl.ru/health | grep -qxF https://amgdl.ru/health || return 1
        fi
    else
        curl "${options[@]}" http://127.0.0.1/health | grep -qx Healthy || return 1
    fi
}

start() {
    compose "$1" up -d --no-build --remove-orphans --wait --wait-timeout 90
}

ln -sfnT "$release" "$state/next"
if ! start "$release" || ! probe || ! mv -Tf "$state/next" "$state/current"; then
    unlink "$state/next" || true
    compose "$release" logs --tail 30 >&2 || true
    if [[ -f "$previous/compose.yaml" ]]; then
        echo "Ошибка запуска. Возвращаю предыдущую версию." >&2
        start "$previous"
    else
        compose "$release" down
    fi
    exit 1
fi

echo "Запущен amgdl.ru, коммит $revision"

# Keep the previous successful release available for rollback.
for old in "$state"/release.????????; do
    [[ -f "$old/.env" && "$old" != "$release" && "$old" != "$previous" ]] || continue
    old_image=$(sed -n 's/^APP_IMAGE=//p' "$old/.env")
    old_smtp=$(sed -n 's/^SMTP_IMAGE=//p' "$old/.env")
    if [[ $old_image =~ ^amgdl:[0-9a-f]{40}-[a-zA-Z0-9]{8}$ ]]; then
        if [[ $old_smtp =~ ^amgdl-smtp:[0-9a-f]{40}-[a-zA-Z0-9]{8}$ ]]; then
            docker image rm "$old_smtp" >/dev/null || continue
        fi
        docker image rm "$old_image" >/dev/null || continue
        rm -rf -- "$old"
    fi
done
