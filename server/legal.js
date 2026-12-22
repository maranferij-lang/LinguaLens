// /privacy, /terms, /support. The App Store requires public URLs for these, and serving them
// from here means there is no separate site to forget about. English and Ukrainian.
const env = require('./env');

const UPDATED = '2026-12-22';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const ai = () => (env.PROVIDER === 'anthropic' ? 'Anthropic (Claude API)' : 'Google (Gemini API)');

const PAGES = {
  privacy: {
    en: () => [
      'Privacy Policy',
      `<p>${esc(env.LEGAL_NAME)} runs the LinguaLens app. This page says what data the app uses and why.</p>
<h2>Photos</h2><p>When you press the shutter, that photo is sent through our server to ${ai()}, which recognises the object. The app asks for your permission before the first photo is sent. We do not store the photo on our server. A small cut-out of the object stays only on your phone.</p>
<h2>Account (optional)</h2><p>If you create an account we store your email, name, chosen avatar and a cryptographic hash of your password, never the password itself. Your saved words, review progress and activity counters are stored so that they survive a new phone.</p>
<h2>Without an account</h2><p>The app creates a random identifier for the installation. It is used to count free daily scans, to pick your word of the day and to remember a subscription. It is not an advertising identifier.</p>
<h2>Usage statistics</h2><p>We count events such as "a scan succeeded" or "a review was done", together with the app version and interface language, under that random identifier. They contain no photos, words or email. You can turn them off in Settings.</p>
<h2>Purchases</h2><p>Payments are handled by Apple. We receive a signed confirmation with the plan and its end date, never your card details.</p>
<h2>Who else processes data</h2><p>${ai()}: photo recognition and translation. Google Cloud: hosting and database.${env.RESEND_API_KEY ? ' Resend: password reset emails.' : ''} We do not sell data and there is no advertising or cross-app tracking.</p>
<h2>Deletion and your rights</h2><p>Settings → Account → Delete account removes the account and all synced words immediately. To get a copy of your data, correct it, or delete statistics, write to us.</p>`,
    ],
    uk: () => [
      'Політика приватності',
      `<p>Застосунок LinguaLens підтримує ${esc(env.LEGAL_NAME)}. Тут описано, які дані він використовує і навіщо.</p>
<h2>Фото</h2><p>Коли ти натискаєш кнопку зйомки, це фото через наш сервер надсилається до ${ai()}, де розпізнається предмет. Перед першим фото застосунок питає твій дозвіл. На нашому сервері фото не зберігається. Маленька вирізка предмета лишається тільки на твоєму телефоні.</p>
<h2>Акаунт (необовʼязковий)</h2><p>Якщо ти створюєш акаунт, ми зберігаємо email, імʼя, обраний аватар і криптографічний хеш пароля, але не сам пароль. Збережені слова, прогрес повторень і лічильники активності зберігаються, щоб не зникнути на новому телефоні.</p>
<h2>Без акаунта</h2><p>Застосунок створює випадковий ідентифікатор встановлення. Він потрібен, щоб рахувати безкоштовні скани за день, обирати слово дня і памʼятати підписку. Це не рекламний ідентифікатор.</p>
<h2>Статистика використання</h2><p>Ми рахуємо події на кшталт «скан вдався» чи «повторення зроблено» разом із версією застосунку й мовою інтерфейсу під цим випадковим ідентифікатором. У них немає фото, слів чи email. Їх можна вимкнути в налаштуваннях.</p>
<h2>Покупки</h2><p>Оплату проводить Apple. Ми отримуємо підписане підтвердження з тарифом і датою завершення, але не дані картки.</p>
<h2>Хто ще обробляє дані</h2><p>${ai()}: розпізнавання фото й переклад. Google Cloud: хостинг і база даних.${env.RESEND_API_KEY ? ' Resend: листи для скидання пароля.' : ''} Ми не продаємо дані, реклами й стеження між застосунками немає.</p>
<h2>Видалення і твої права</h2><p>Налаштування → Акаунт → Видалити акаунт одразу стирає акаунт і всі синхронізовані слова. Щоб отримати копію даних, виправити їх чи видалити статистику, напиши нам.</p>`,
    ],
  },
  terms: {
    en: () => [
      'Terms of Use',
      `<p>By using LinguaLens you agree to these terms and to Apple's <a href="https://www.apple.com/legal/internet-services/itunes/dev/stdeula/">standard licence agreement</a>.</p>
<h2>The service</h2><p>Words, translations and examples are produced by artificial intelligence and may contain mistakes. Do not rely on them where an error could cause harm.</p>
<h2>LinguaLens Pro</h2><p>Pro is an auto-renewing subscription, available for a week, a month, three months or a year. The price is shown before purchase. Payment is charged to your Apple Account at confirmation, or when the free trial ends if you had one. It renews automatically for the same period unless cancelled at least 24 hours before the end of the current one. Manage or cancel it in your Apple Account settings. Refunds are handled by Apple.</p>
<h2>Fair use</h2><p>Pro scanning has no limit for a person learning a language. We may slow down automated use. Do not photograph people without their consent or upload unlawful content.</p>`,
    ],
    uk: () => [
      'Умови користування',
      `<p>Користуючись LinguaLens, ти погоджуєшся з цими умовами та зі <a href="https://www.apple.com/legal/internet-services/itunes/dev/stdeula/">стандартною ліцензійною угодою</a> Apple.</p>
<h2>Сервіс</h2><p>Слова, переклади й приклади створює штучний інтелект, у них можливі помилки. Не покладайся на них там, де помилка може нашкодити.</p>
<h2>LinguaLens Pro</h2><p>Pro — це підписка з автопоновленням на тиждень, місяць, три місяці або рік. Ціна показується до покупки. Кошти списуються з твого Apple Account під час підтвердження або після завершення безкоштовного періоду, якщо він був. Підписка поновлюється на той самий строк, якщо не скасувати її щонайменше за 24 години до кінця поточного. Керувати нею можна в налаштуваннях Apple Account. Повернення коштів проводить Apple.</p>
<h2>Чесне користування</h2><p>Для людини, яка вчить мову, сканування в Pro не обмежене. Автоматизоване використання ми можемо сповільнити. Не фотографуй людей без їхньої згоди й не надсилай незаконний вміст.</p>`,
    ],
  },
  support: {
    en: () => ['Support', '<p>Questions, a lost password, a wrong translation or a payment problem: write to us and say which phone and app version you have (the version is at the bottom of Settings).</p>'],
    uk: () => ['Підтримка', '<p>Запитання, забутий пароль, неправильний переклад чи проблема з оплатою: напиши нам і вкажи модель телефона та версію застосунку (вона внизу налаштувань).</p>'],
  },
};

function page(name, lang) {
  if (!Object.hasOwn(PAGES, name)) return null;
  const l = lang === 'uk' ? 'uk' : 'en';
  const [title, body] = PAGES[name][l]();
  const mail = esc(env.SUPPORT_EMAIL);
  return `<!DOCTYPE html><html lang="${l}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} · LinguaLens</title>
<style>:root{color-scheme:light dark}body{font:17px/1.6 -apple-system,system-ui,sans-serif;max-width:40rem;margin:0 auto;padding:2rem 1.25rem;background:#faf8f4;color:#26221c}h1{font-size:1.7rem;line-height:1.2}h2{font-size:1.1rem;margin:1.8rem 0 .3rem}p{margin:.4rem 0}a{color:#5b4fd6}small{opacity:.7}@media(prefers-color-scheme:dark){body{background:#151412;color:#eee9e0}a{color:#a79eff}}</style></head>
<body><h1>${title}</h1>${body}${mail ? `<p><a href="mailto:${mail}">${mail}</a></p>` : ''}
<p><small>${UPDATED} · <a href="/${name}?lang=${l === 'uk' ? 'en' : 'uk'}">${l === 'uk' ? 'English' : 'Українською'}</a></small></p></body></html>`;
}

module.exports = { page };
