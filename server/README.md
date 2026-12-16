# Форма обратной связи → Telegram

Форма размещается на GitHub Pages, обработчик — отдельно. Сейчас отправка отключена:
бот ещё не создан, адрес обработчика и юридические документы не заданы.
Никакие контакты посетителей не сохраняются в браузере или репозитории.

## Подключение

1. В Telegram открыть https://t.me/BotFather, выполнить `/newbot`, выбрать имя и username.
   Токен хранить в менеджере паролей; не публиковать его в GitHub и не вставлять в HTML/JS.
2. Открыть созданного бота и нажать «Запустить». Для группы добавить бота в группу.
   Определить chat_id нужного получателя по `getUpdates` в защищённом окружении.
3. Разместить `telegram-worker.mjs` на Cloudflare Workers с конфигурацией `wrangler.toml`.
   Создание аккаунта, выбор тарифа и развёртывание пока не выполнялись.
   Из каталога `server`: `npx wrangler deploy`.
4. Добавить секреты через настройки Worker или команды `npx wrangler secret put TELEGRAM_BOT_TOKEN`
   и `npx wrangler secret put TELEGRAM_CHAT_ID`. Не записывать значения в `wrangler.toml`.
5. После согласования с юристом опубликовать политику и согласие. Указать их реальные URL
   в `contact-config.json`; задать одинаковый `consentVersion` в JSON и `CONSENT_VERSION` Worker.
   Шаблонные юридические тексты намеренно не созданы.
6. В Worker оставить `ALLOWED_ORIGIN=https://dmtrvrnv.github.io`, проверить уникальность
   namespace_id ограничения запросов в аккаунте, установить `FORM_ENABLED=true` и развернуть.
   В `contact-config.json` указать HTTPS-адрес Worker с путём `/contact`.
7. Отправить согласованную тестовую заявку и подтвердить получение в нужном чате.
   Только после этого публиковать заполненную конфигурацию формы.

Для хостинга в другой среде можно адаптировать обработчик. Выбор места обработки
и передачи персональных данных, тексты и сроки хранения нужно согласовать с юристом.

## Проверки

`node --test server/telegram-worker.test.mjs` из корня сайта.
Тесты подменяют Telegram API: реальные сообщения не отправляются.
Форма включается, только когда заданы endpoint, privacyPolicyUrl, consentUrl и consentVersion.
При ошибке введённые данные сохраняются в полях; повторная отправка во время запроса блокируется.
Ответ об успехе возвращается только при `ok: true` от Telegram.
Лимит: 5 попыток в минуту на сетевой адрес, приблизительный, отдельно по локациям Cloudflare.
Контактные данные, токены и ответы Telegram не выводятся в логи обработчика.

Документация:
- https://core.telegram.org/bots/features#botfather
- https://core.telegram.org/bots/api#sendmessage
- https://developers.cloudflare.com/workers/configuration/secrets/
- https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/
