// Every rule SafePasta knows. This file is the one to edit when you add a
// detector for your country, your company or your favourite API.
//
// A rule is:
//   type      placeholder name, e.g. EMAIL -> [EMAIL_1]
//   re        a global regular expression
//   group     (optional) capture group holding the sensitive part; default 0
//   validate  (optional) (value, match, text) => boolean, to reject lookalikes
//   priority  (optional) wins overlaps; default 50
//
// Keep every quantifier bounded or unambiguous: rules run on untrusted text.

import {
  card, iban, ipv4, ipv6, isInert, isPasswordLabel, looksLikeSecret, phone, dni, cpf, nir,
} from './validators.js';

const B = '(?<![A-Za-z0-9_])'; // not glued to a preceding identifier
const E = '(?![A-Za-z0-9_-])';

const key = (type, body, extra = {}) => ({
  type, re: new RegExp(`${B}(?:${body})${E}`, 'g'), priority: 90, ...extra,
});

export const secretRules = [
  {
    type: 'PRIVATE_KEY',
    re: /-----BEGIN (?:[A-Z0-9]+ ){0,4}PRIVATE KEY(?: BLOCK)?-----[\s\S]*?(?:-----END (?:[A-Z0-9]+ ){0,4}PRIVATE KEY(?: BLOCK)?-----|$(?![\s\S]))/g,
    priority: 100,
  },
  // AI providers
  key('ANTHROPIC_KEY', 'sk-ant-[A-Za-z0-9_-]{20,}'),
  key('OPENROUTER_KEY', 'sk-or-(?:v1-)?[A-Za-z0-9]{20,}'),
  key('OPENAI_KEY', 'sk-(?:proj|svcacct|admin|None)-[A-Za-z0-9_-]{20,}|sk-[A-Za-z0-9]{32,}'),
  key('GOOGLE_KEY', 'AIza[A-Za-z0-9_-]{35}|GOCSPX-[A-Za-z0-9_-]{20,}|ya29\\.[A-Za-z0-9_-]{20,}'),
  key('HUGGINGFACE_TOKEN', 'hf_[A-Za-z0-9]{30,}'),
  key('GROQ_KEY', 'gsk_[A-Za-z0-9]{40,}'),
  key('XAI_KEY', 'xai-[A-Za-z0-9]{40,}'),
  key('REPLICATE_TOKEN', 'r8_[A-Za-z0-9]{30,}'),
  // Code hosting and packages
  key('GITHUB_TOKEN', 'gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,}'),
  key('GITLAB_TOKEN', 'gl(?:pat|dt|rt|cbt|ptt|ft|soat)-[A-Za-z0-9_.-]{20,}'),
  key('NPM_TOKEN', 'npm_[A-Za-z0-9]{36}'),
  key('PYPI_TOKEN', 'pypi-[A-Za-z0-9_-]{50,}'),
  // Cloud
  key('AWS_KEY_ID', '(?:AKIA|ASIA|ABIA|ACCA)[A-Z0-9]{16}'),
  { type: 'AZURE_KEY', re: /(?:AccountKey|SharedAccessKey)=([A-Za-z0-9+/]{40,}={0,2})/g, group: 1, priority: 90 },
  key('DIGITALOCEAN_TOKEN', 'do[opr]_v1_[a-f0-9]{64}'),
  key('DATABRICKS_TOKEN', 'dapi[a-f0-9]{32}(?:-\\d)?'),
  key('SUPABASE_KEY', 'sbp_[a-f0-9]{40}|sb_secret_[A-Za-z0-9_-]{20,}'),
  key('VAULT_TOKEN', 'hv[sbr]\\.[A-Za-z0-9_-]{24,}'),
  // Payments and commerce
  key('STRIPE_KEY', '(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}|whsec_[A-Za-z0-9+/]{24,}'),
  key('SHOPIFY_TOKEN', 'shp(?:at|ca|pa|ss)_[a-fA-F0-9]{32}'),
  // Messaging
  key('SLACK_TOKEN', 'xox[abeprs]-[A-Za-z0-9-]{10,}|xapp-\\d-[A-Za-z0-9-]{20,}'),
  { type: 'SLACK_WEBHOOK', re: /https:\/\/hooks\.slack\.com\/(?:services|workflows|triggers)\/[A-Za-z0-9/_-]{20,}/g, priority: 90 },
  { type: 'DISCORD_WEBHOOK', re: /https:\/\/(?:\w+\.)?discord(?:app)?\.com\/api\/webhooks\/\d{15,21}\/[\w-]{50,}/g, priority: 90 },
  key('DISCORD_TOKEN', '[MNO][A-Za-z0-9_-]{23,27}\\.[A-Za-z0-9_-]{6}\\.[A-Za-z0-9_-]{27,45}'),
  key('TELEGRAM_TOKEN', '\\d{8,10}:AA[A-Za-z0-9_-]{32,34}'),
  key('SENDGRID_KEY', 'SG\\.[A-Za-z0-9_-]{16,32}\\.[A-Za-z0-9_-]{32,64}'),
  key('TWILIO_KEY', 'SK[a-f0-9]{32}'),
  key('MAILGUN_KEY', 'key-[a-f0-9]{32}'),
  // Productivity
  key('NOTION_TOKEN', 'ntn_[A-Za-z0-9]{40,}|secret_[A-Za-z0-9]{43}'),
  key('LINEAR_KEY', 'lin_(?:api|oauth)_[A-Za-z0-9]{32,}'),
  // Generic
  key('JWT', 'eyJ[A-Za-z0-9_-]{8,}\\.eyJ[A-Za-z0-9_-]{8,}\\.[A-Za-z0-9_-]{8,}', { priority: 85 }),
  {
    // postgres://user:PASSWORD@host — the host stays, so the AI can still help.
    type: 'PASSWORD',
    re: /[A-Za-z][A-Za-z0-9+.-]{1,20}:\/\/[^\s:/@"'<>]{0,128}:([^\s"'<>]{1,256}?)@(?=[A-Za-z0-9[.-])/g,
    group: 1,
    priority: 95,
    validate: (v) => !/^\d{1,5}[/?#]/.test(v) && !isInert(v),
  },
  {
    type: 'AUTH_TOKEN',
    re: /\b(?:Bearer|Authorization["']?[ \t]{0,4}[:=][ \t]{0,4}["']?(?:Basic|Token|ApiKey|Digest))[ \t]{1,4}([A-Za-z0-9._~+/=-]{16,})/gi,
    group: 1,
    priority: 80,
    validate: (v) => /\d/.test(v) || /[A-Z].*[a-z]|[a-z].*[A-Z]/.test(v.slice(1)),
  },
  {
    // password = "…", API_KEY: …, "client_secret": "…", --token=…
    type: 'SECRET',
    re: /(?<![A-Za-z0-9_.-])([A-Za-z0-9_.-]{0,60}?(?:password|passwd|passphrase|pwd|secret|token|api[_-]?key|access[_-]?key|private[_-]?key|encryption[_-]?key|signing[_-]?key|auth[_-]?key|account[_-]?key|credentials?|session[_-]?id|jsessionid|phpsessid|connect\.sid|csrf[_-]?token|contraseña|mot de passe|passwort|senha|пароль|密码|كلمة المرور|كلمة مرور|كلمة السر|كلمة سر|الرقم السري|رمز الدخول|مفتاح الوصول|مفتاح واجهة البرمجة)(?:[_-]?(?:key|id|value|hash|base|prod|dev|staging|live|test)){0,2})["'`]?[ \t]{0,8}(?::=|=>|[:=])[ \t]{0,8}(?:"([^"\r\n]{3,512})"|'([^'\r\n]{3,512})'|`([^`\r\n]{3,512})`|([^\s"'`,;<>()[\]{}]{4,512}))/gi,
    group: [2, 3, 4, 5],
    priority: 70,
    label: (m) => (isPasswordLabel(m[1]) ? 'PASSWORD' : 'SECRET'),
    validate: (v, m) => looksLikeSecret(v, m[1], m[5] !== undefined),
  },
  // Passwords on the command line: mysql -pSECRET, curl -u user:SECRET, sshpass -p SECRET
  { type: 'PASSWORD', re: /\b(?:mysql|mysqldump|mysqladmin|mariadb)\b[^\r\n]{0,200}? -p([^\s"']{3,128})/g, group: 1, priority: 72, validate: (v) => !isInert(v) },
  { type: 'PASSWORD', re: /\bcurl\b[^\r\n]{0,300}? (?:-u|--user)[ =]["']?[^\s:"']{1,64}:([^\s"']{3,128})/g, group: 1, priority: 72, validate: (v) => !isInert(v) },
  { type: 'PASSWORD', re: /\bsshpass -p ?["']?([^\s"']{3,128})/g, group: 1, priority: 72, validate: (v) => !isInert(v) },
  {
    // "the password is hunter2" — only when it does not look like a normal word.
    type: 'PASSWORD',
    re: /\b(?:password|passcode|passphrase|pin(?: code)?|mot de passe|contraseña) (?:is|est|es) ["']?([^\s"',;]{4,64})/gi,
    group: 1,
    priority: 71,
    validate: (v) => /\d/.test(v) && !isInert(v),
  },
];

export const personalRules = [
  {
    type: 'EMAIL',
    re: /(?<![A-Za-z0-9._%+-])[A-Za-z0-9](?:[A-Za-z0-9._%+-]{0,63})@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,62})\.){1,6}[A-Za-z]{2,24}(?![A-Za-z0-9-])/g,
    priority: 75,
    // git@github.com:owner/repo is an address of a server, not of a person;
    // icon@2x.png is a file name.
    validate: (v, m, text) => !(/^git@/.test(v) && /[:/]/.test(text[m.index + v.length] || ''))
      && !/\.(?:png|jpe?g|gif|webp|svg|js|ts|css|json|md)$/i.test(v),
  },
  { type: 'CARD', re: /(?<![\w./-])[2-6]\d{3}(?:[ -]?\d{4}){2}[ -]?\d{1,7}(?![\w-]|\.\d)|(?<![\w./-])3[47]\d{2}[ -]?\d{6}[ -]?\d{5}(?![\w-]|\.\d)/g, validate: card, priority: 65 },
  { type: 'IBAN', re: /(?<![A-Za-z0-9])[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,3})?(?![A-Za-z0-9])/g, validate: iban, priority: 66 },
  { type: 'IP', re: /(?<![\d.A-Za-z_-])(?:\d{1,3}\.){3}\d{1,3}(?![\d_-]|\.\d)/g, validate: ipv4, priority: 60 },
  { type: 'IP', re: /(?<![A-Za-z0-9:.])(?:[A-Fa-f0-9]{0,4}:){2,7}[A-Fa-f0-9]{0,4}(?![A-Za-z0-9:])/g, validate: ipv6, priority: 60 },
  { type: 'MAC', re: /(?<![A-Fa-f0-9:-])(?:[A-Fa-f0-9]{2}([:-]))(?:[A-Fa-f0-9]{2}\1){4}[A-Fa-f0-9]{2}(?![A-Fa-f0-9:-])/g, priority: 62 },
  {
    type: 'PHONE',
    re: /(?<![\w.+/=#-])(?:\+|00)[1-9]\d{0,2}[ .-]?(?:\(\d{1,4}\)[ .-]?)?\d{1,4}(?:[ .-]?\d{2,4}){1,5}(?![\w-]|\.\d)|(?<![\w.+/=#-])(?:\(\d{3}\) ?|\d{3}[ .-])\d{3}[ .-]\d{4}(?![\w-]|\.\d)|(?<![\w.+/=#-])0\d(?:[ .-]\d{2}){4}(?![\w-]|\.\d)/g,
    validate: phone,
    priority: 40,
  },
  { type: 'PHONE', re: /\b(?:phone|mobile|cell|tel|telephone|whatsapp|fax|téléphone|telefono|teléfono|telefon)(?: ?(?:number|no\.?|#))?["']?[ \t]{0,4}[:=][ \t]{0,4}["']?(\+?\d[\d ().-]{5,20}\d)/gi, group: 1, validate: phone, priority: 55 },
  { type: 'PHONE', re: /(?<![\p{L}\p{N}_])(?:رقم[ \t]{1,4})?(?:هاتف|جوال|الهاتف|الجوال)[ \t]{0,4}[:=][ \t]{0,4}["']?(\+?\d[\d ().-]{5,20}\d)/gu, group: 1, validate: phone, priority: 55 },
  { type: 'USERNAME', re: /(?<![\p{L}\p{N}_])(?:اسم[ \t]{1,4}المستخدم|اسم[ \t]{1,4}الدخول)[ \t]{0,4}[:=][ \t]{0,4}["']?([\p{L}\p{N}_][\p{L}\p{N}_.@-]{1,63})(?![\p{L}\p{N}_.@-])/gu, group: 1, validate: (v) => !isInert(v), priority: 58 },
    // Arabic labels for everyday identifiers. The label is required, so ordinary
    // sentences mentioning an account or an ID stay untouched.
  { type: 'BANK_ACCOUNT', re: /(?<![\p{L}\p{N}_])(?:رقم[ \t]{1,4})?(?:الحساب[ \t]{1,4}البنكي|الحساب[ \t]{1,4}المصرفي|حساب[ \t]{1,4}بنكي|حساب[ \t]{1,4}مصرفي|رقم[ \t]{1,4}الحساب)[ \t]{0,4}[:=][ \t]{0,4}["']?(\d(?:[ -]?\d){7,29})(?!\d)/gu, group: 1, priority: 63 },
  { type: 'NATIONAL_ID', re: /(?<![\p{L}\p{N}_])(?:الرقم[ \t]{1,4}القومي|رقم[ \t]{1,4}الهوية|الهوية[ \t]{1,4}الوطنية|رقم[ \t]{1,4}بطاقة[ \t]{1,4}الهوية)[ \t]{0,4}[:=][ \t]{0,4}["']?(\d(?:[ -]?\d){9,17})(?!\d)/gu, group: 1, priority: 63 },
  { type: 'PASSPORT', re: /(?<![\p{L}\p{N}_])(?:رقم[ \t]{1,4})?(?:جواز[ \t]{1,4}السفر|الجواز)[ \t]{0,4}[:=][ \t]{0,4}["']?([A-Za-z0-9]{6,12})(?![A-Za-z0-9])/gu, group: 1, validate: (v) => /\d/.test(v) && !isInert(v), priority: 63 },
  { type: 'SECRET', re: /(?<![\p{L}\p{N}_])(?:رمز[ \t]{1,4}التحقق|كود[ \t]{1,4}التحقق|رمز[ \t]{1,4}التأكيد)[ \t]{0,4}[:=][ \t]{0,4}["']?(\d{4,8})(?!\d)/gu, group: 1, priority: 63 },
  {
    {
    // Algerian NIN: 18 digits next to a label (décret exécutif 10-210, via fr.wikipedia
    // "Numéro d'identification national (Algérie)"). No public checksum is documented,
    // so require the label rather than hiding any 18-digit number.
    type: 'NATIONAL_ID',
    re: /(?<![A-Za-z0-9])(?:num[eé]ro\s+d['’]identification\s+national(?:e)?|\bNIN\b|national\s+identification\s+number|رقم\s+(?:التعريف|الهوية)\s+الوطن(?:ي|ية)(?:\s+الموحد)?)(?![A-Za-z])(?:[ \t]{1,4}[:=]?[ \t]{0,8}|[:=][ \t]{0,8})["']?(\d(?:[ -]?\d){17})(?!\d)/gi,
    group: 1,
    priority: 63,
  },
  {
    // C:\Users\NAME, /Users/NAME, /home/NAME — stack traces leak these all day.
    type: 'USERNAME',
    re: /(?:[A-Za-z]:(?:\\{1,2}|\/)Users(?:\\{1,2}|\/)|(?<![\w.])\/(?:Users|home)\/)([^\\/\s:*?"'<>|,;)\]]{2,64})/g,
    group: 1,
    priority: 58,
    validate: (v) => !/^(?:public|default|all|shared|runner|runneradmin|user|username|you|name|root|node|app|ubuntu|vscode|linuxbrew|me|your.*|\$.*|%.*|\{.*|\.+)$/i.test(v) && !isInert(v),
  },
  // Government IDs. Only formats with a checksum or a distinctive shape.
  { type: 'SSN', re: /(?<![\w-])(?!000|666|9\d\d)\d{3}-(?!00)\d{2}-(?!0000)\d{4}(?![\w-])/g, priority: 64 },
  { type: 'NATIONAL_ID', re: /(?<![\w-])(?:\d{8}|[XYZ]\d{7})-?[A-Z](?![\w-])/g, validate: dni, priority: 63 },
  { type: 'NATIONAL_ID', re: /(?<![\w.-])\d{3}\.\d{3}\.\d{3}-\d{2}(?![\w-])/g, validate: cpf, priority: 63 },
  { type: 'NATIONAL_ID', re: /(?<![\w.-])[12] ?\d{2} ?(?:0[1-9]|1[0-2]) ?(?:\d{2}|2[AB]) ?\d{3} ?\d{3} ?\d{2}(?![\w-])/g, validate: nir, priority: 67 },
  { type: 'NATIONAL_ID', re: /(?<!\w)[A-CEGHJ-PR-TW-Z][A-CEGHJ-NPR-TW-Z] ?\d{2} ?\d{2} ?\d{2} ?[A-D](?!\w)/g, priority: 63 },
  { type: 'NATIONAL_ID', re: /(?<!\w)[A-Z]{6}\d{2}[A-EHLMPRST]\d{2}[A-Z]\d{3}[A-Z](?!\w)/g, priority: 63 },
];
