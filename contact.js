// Только публичные настройки. Токен Telegram хранится в серверном обработчике.
(async () => {
  const form = document.querySelector('#contact-form');
  if (!form) return;
  const button = form.querySelector('button');
  const status = document.querySelector('#contact-status');
  const phone = form.elements.phone;
  const name = form.elements.name;
  let config;
  let sending = false;

  function show(message, state = '') {
    status.textContent = message;
    status.className = `contact__status ${state}`;
  }
  function validUrl(value) {
    if (typeof value !== 'string' || !value.trim()) return null;
    try {
      const url = new URL(value, location.href);
      return url.protocol === 'https:' ? url.href : null;
    } catch { return null; }
  }
  phone.addEventListener('input', () => phone.setCustomValidity(''));
  name.addEventListener('input', () => name.setCustomValidity(''));
  // Обработчик регистрируется до загрузки настроек: ввод никогда не уходит через GET.
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!config || sending) return;
    const digits = phone.value.replace(/\D/g, '');
    phone.setCustomValidity(digits.length >= 10 && digits.length <= 15 && /^[+\d\s().-]+$/.test(phone.value) ? '' : 'Укажите корректный номер: от 10 до 15 цифр.');
    name.setCustomValidity(name.value.trim().length >= 2 ? '' : 'Укажите имя: не менее двух символов.');
    if (!form.reportValidity()) return;
    sending = true;
    button.disabled = true;
    button.textContent = 'Отправляем…';
    form.setAttribute('aria-busy', 'true');
    show('Отправляем вашу заявку…');
    try {
      const response = await fetch(config.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'omit',
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({
          name: name.value.trim(), phone: phone.value.trim(),
          message: form.elements.message.value.trim(),
          website: form.elements.website.value,
          consent: form.elements.consent.checked,
          consentVersion: config.consentVersion
        })
      });
      const result = await response.json();
      if (!response.ok || result.ok !== true) {
        throw new Error(response.status === 429 ? 'rate-limit' : 'delivery-failed');
      }
      form.reset();
      show('Заявка отправлена. Мы свяжемся с вами по указанному телефону.', 'is-success');
    } catch (error) {
      show(error.message === 'rate-limit'
        ? 'Слишком много попыток. Подождите минуту или позвоните нам.'
        : 'Не удалось подтвердить отправку. Ваши данные остались в форме. Попробуйте позже или позвоните нам.', 'is-error');
    } finally {
      sending = false;
      button.disabled = false;
      button.textContent = 'Отправить заявку';
      form.removeAttribute('aria-busy');
    }
  });

  try {
    const response = await fetch('contact-config.json', { cache: 'no-store', credentials: 'omit' });
    if (!response.ok) return;
    const settings = await response.json();
    const endpoint = validUrl(settings.endpoint);
    const privacy = validUrl(settings.privacyPolicyUrl);
    const consent = validUrl(settings.consentUrl);
    if (!endpoint || !privacy || !consent || typeof settings.consentVersion !== 'string' || !settings.consentVersion.trim()) return;
    config = { endpoint, consentVersion: settings.consentVersion };
    document.querySelector('#privacy-link').href = privacy;
    document.querySelector('#consent-link').href = consent;
    document.querySelector('#contact-consent-row').hidden = false;
    form.elements.consent.disabled = false;
    button.disabled = false;
    show('Для обратной связи достаточно имени и телефона.');
  } catch {
    // При недоступной конфигурации остаётся видимое сообщение и контактный телефон.
  }
})();
