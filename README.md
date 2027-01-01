# amgdl.ru

Приложение на C# и ASP.NET Core 11. Kestrel слушает порт 8080 в контейнере.
Пока на главной странице выводится `amgdl.ru`, а `/health` возвращает `Healthy`.

## Локальный запуск

```bash
HTTP_PORT=127.0.0.1:8080 docker compose up -d --build --wait
curl http://127.0.0.1:8080/health
docker compose down
```

Для сборки достаточно Docker Engine 25+ и Docker Compose 2.24.4+.
SDK и среда выполнения .NET загружаются из официальных образов Microsoft.

## Первый запуск на CentOS Stream 9

На сервере нужны [Docker Engine с Compose и Buildx](https://docs.docker.com/engine/install/centos/),
Git, Bash, curl и flock. Команды выполняются от root. Для HTTP нужен свободный
порт 80/tcp, для HTTPS дополнительно 443/tcp. Разрешите входящие подключения
к этим портам в сетевых правилах VPS.

```bash
dnf install -y git-core curl util-linux
systemctl enable --now docker
curl -fsSL https://raw.githubusercontent.com/iF-22/amgdl.ru/main/deploy.sh -o /root/amgdl-deploy.sh
bash /root/amgdl-deploy.sh
```

## Обновление

Из SSH-сессии на VPS выполните

```bash
/opt/amgdl/current/deploy.sh
```

Скрипт скачивает текущий коммит `main` из GitHub во временный каталог,
собирает образ на VPS и проверяет запуск через Docker и HTTP.
При замене контейнера возможен короткий перерыв. Если проверка не прошла,
скрипт пытается вернуть предыдущий успешный релиз. Повторный запуск
использует сохранённые настройки HTTPS. Одновременно выполняется один деплой.

## HTTPS

Когда DNS-записи amgdl.ru указывают на VPS и оба порта доступны извне,
выполните один раз

```bash
/opt/amgdl/current/deploy.sh --letsencrypt
```

Чтобы добавить перенаправление с www.amgdl.ru с сохранением пути и параметров,
сначала направьте на сервер и это имя, затем выполните

```bash
/opt/amgdl/current/deploy.sh --letsencrypt --www
```

Если есть записи AAAA, сервер должен быть доступен и по IPv6.
В режиме HTTPS Caddy принимает запросы на 80 и 443, перенаправляет HTTP на HTTPS
и проксирует запросы к Kestrel по внутренней сети Docker. Caddy получает
и продлевает сертификаты Let's Encrypt. Ключи и сертификаты хранятся
в постоянном томе `amgdl_caddy_data`.

## Проверка на сервере

```bash
cd /opt/amgdl/current
docker compose ps
docker compose logs --tail 50
```
