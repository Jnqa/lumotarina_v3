# Восстановление и автоматическое продление Let's Encrypt

`certbot` в `docker-compose.prod.yml` — одноразовый контейнер, а не постоянно работающий сервис. Сам по себе он не продлевает сертификаты. После продления Nginx также нужно перечитать файлы сертификатов. Для этого в репозитории есть скрипт и systemd timer.

## Восстановить истёкшие сертификаты

Выполняйте команды на сервере из `/lumotarina`:

```bash
cd /lumotarina
docker compose -f docker-compose.prod.yml run --rm certbot renew \
  --webroot --webroot-path=/var/www/certbot
docker compose -f docker-compose.prod.yml exec -T nginx-proxy nginx -s reload
```

`renew` использует сохранённые Certbot конфигурации и обновит сертификаты, которые пора обновить, в том числе уже истёкшие. Если Certbot сообщает, что сертификата или конфигурации обновления нет, сначала выпустите его через `certonly` с адресом электронной почты владельца:

```bash
docker compose -f docker-compose.prod.yml run --rm certbot certonly \
  --webroot --webroot-path=/var/www/certbot \
  -d dnd.lumotarina.ru -d api-dnd.lumotarina.ru \
  --email you@example.com --agree-tos --no-eff-email
```

Замените `you@example.com` на адрес владельца. Для `notify.lumotarina.ru` при отсутствии его renewal-конфигурации выпустите сертификат отдельно, заменив домен в команде выше. Перед выпуском проверьте, что домен указывает на сервер, порт 80 доступен извне, а Nginx обслуживает ACME-путь. В `infra/nginx/proxy.conf` для `notify` этот путь должен возвращать файл challenge, а не проксировать запрос приложению.

Проверьте срок сертификата с клиента:

```bash
echo | openssl s_client -servername dnd.lumotarina.ru \
  -connect dnd.lumotarina.ru:443 2>/dev/null |
  openssl x509 -noout -dates
```

Повторите для `api-dnd.lumotarina.ru` и `notify.lumotarina.ru`.

## Включить автоматическое продление

Из корня репозитория на сервере установите systemd unit и timer:

```bash
cd /lumotarina
install -m 0644 infra/systemd/lumotarina-certbot-renew.service \
  /etc/systemd/system/lumotarina-certbot-renew.service
install -m 0644 infra/systemd/lumotarina-certbot-renew.timer \
  /etc/systemd/system/lumotarina-certbot-renew.timer
systemctl daemon-reload
systemctl enable --now lumotarina-certbot-renew.timer
```

Timer запускает проверку обновления раз в день; Certbot обновляет сертификаты только когда это необходимо. После успешного `renew` скрипт перечитывает конфигурацию Nginx, чтобы тот начал отдавать новый сертификат.

Проверить таймер и результат последнего запуска:

```bash
systemctl list-timers lumotarina-certbot-renew.timer
systemctl status lumotarina-certbot-renew.timer
journalctl -u lumotarina-certbot-renew.service --since "7 days ago" --no-pager
```

При ошибке обновления проверьте DNS A/AAAA-записи домена, доступность порта 80, каталоги `letsencrypt` и `certbot-www`, а также содержимое renewal-конфигураций в `letsencrypt/renewal/`.
