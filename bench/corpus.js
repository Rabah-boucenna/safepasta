// Labelled samples: [name, text, the exact string that must disappear]. Fake keys are generated, never
// written out, so secret scanners do not flag this repository.

let seed = 42;
const rnd = (n) => { // mulberry32: small, repeatable, evenly spread
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) % n;
};
const pick = (chars, n) => Array.from({ length: n }, () => chars[rnd(chars.length)]).join('');
const AN = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const HEX = '0123456789abcdef';
const UP = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const b64url = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');

const keys = {
  openai: `sk-proj-${pick(AN, 48)}`, openaiOld: `sk-${pick(AN, 48)}`, anthropic: `sk-ant-api03-${pick(AN, 80)}`,
  google: `AIza${pick(AN, 35)}`, github: `ghp_${pick(AN, 36)}`, githubFine: `github_pat_${pick(AN, 22)}_${pick(AN, 59)}`,
  gitlab: `glpat-${pick(AN, 20)}`, aws: `AKIA${pick(UP, 16)}`, awsSecret: pick(`${AN}/+`, 40),
  slack: `xoxb-${pick('0123456789', 12)}-${pick(AN, 24)}`, stripe: `sk_live_${pick(AN, 24)}`, hf: `hf_${pick(AN, 34)}`,
  npm: `npm_${pick(AN, 36)}`, sendgrid: `SG.${pick(AN, 22)}.${pick(AN, 43)}`, telegram: `${pick('123456789', 10)}:AA${pick(AN, 33)}`,
  hex: pick(HEX, 32), jwt: `${b64url({ alg: 'HS256', typ: 'JWT' })}.${b64url({ sub: 'u1', name: 'x' })}.${pick(AN, 43)}`,
};
const pem = `-----BEGIN RSA PRIVATE KEY-----\n${pick(AN, 64)}\n${pick(AN, 64)}\n-----END RSA PRIVATE KEY-----`;

export const mustHide = [
  ...Object.entries(keys).filter(([k]) => !['awsSecret', 'hex'].includes(k)).flatMap(([k, v]) => [
    [`${k}, bare`, `it fails with ${v} every time`, v],
    [`${k}, in quotes`, `client = new Client("${v}");`, v],
  ]),
  ['AWS secret in env file', `AWS_SECRET_ACCESS_KEY=${keys.awsSecret}`, keys.awsSecret],
  ['hex key in JSON', `{"client_secret": "${keys.hex}"}`, keys.hex],
  ['hex key in YAML', `  api_key: ${keys.hex}`, keys.hex],
  ['private key', `key:\n${pem}\nend`, pem],
  ['postgres URL', 'postgres://admin:S3cr3tPw@db.acme.io:5432/prod', 'S3cr3tPw'],
  ['mongodb URL with symbols', 'mongodb+srv://root:p%40ss!w0rd@cluster0.mongodb.net', 'p%40ss!w0rd'],
  ['redis URL without user', 'redis://:sup3rs3cret@10.0.0.5:6379', 'sup3rs3cret'],
  ['env password', 'DB_PASSWORD=correct-horse-battery', 'correct-horse-battery'],
  ['quoted password with spaces', 'password = "my dog has 3 legs"', 'my dog has 3 legs'],
  ['flag', 'mysqldump --user=root --password=hunter2 shop', 'hunter2'],
  ['mysql short flag', 'mysql -u root -phunter2 shop', 'hunter2'],
  ['password in a sentence', 'the wifi password is hunter2-guest', 'hunter2-guest'],
  ['French password label', 'Mot de passe : Soleil2024!', 'Soleil2024!'],
  ['Arabic username label', 'اسم المستخدم: fixture_account_37', 'fixture_account_37'],
  ['Arabic access key label', 'مفتاح الوصول: fixture-Z9-unused', 'fixture-Z9-unused'],
  ['Arabic phone label', 'هاتف: 12341234', '12341234'],
  ['Arabic mobile label', 'جوال: 12341234', '12341234'],
  ['Arabic password label', 'كلمة المرور: Shams2024!', 'Shams2024!'],
  ['Arabic bank account label', 'رقم الحساب البنكي: 1234567890123456', '1234567890123456'],
  ['Arabic national ID label', 'الرقم القومي: 29901011234567', '29901011234567'],
  ['Arabic passport label', 'رقم جواز السفر: A12345678', 'A12345678'],
  ['Arabic verification code label', 'رمز التحقق: 483920', '483920'],
  ['Arabic password label without article', 'كلمة مرور: Shams2024!', 'Shams2024!'],
  ['connection string', 'Server=db1;User Id=sa;Password=Qwerty!99;Encrypt=true', 'Qwerty!99'],
  ['curl header', `curl -H "Authorization: Bearer ${keys.hex}" https://api.x.io`, keys.hex],
  ['curl basic auth', 'curl -u admin:Tr0ub4dor https://api.x.io', 'Tr0ub4dor'],
  ['cookie', `Cookie: sessionid=${keys.hex}; theme=dark`, keys.hex],
  ['token in query string', `GET /cb?access_token=${keys.hex}&x=1`, keys.hex],
  ['email', 'ask sara.k+test@mail.acme.co.uk please', 'sara.k+test@mail.acme.co.uk'],
  ['email in angle brackets', 'From: Sara <sara@acme.io>', 'sara@acme.io'],
  ['phone, Algeria', 'call +213 555 12 34 56', '+213 555 12 34 56'],
  ['phone, US', 'call (415) 555-0132 now', '(415) 555-0132'],
  ['phone, France', 'appelez le 06 12 34 56 78', '06 12 34 56 78'],
  ['phone, UK', 'ring +44 20 7946 0958', '+44 20 7946 0958'],
  ['phone, Saudi Arabia', 'whatsapp: 0501234567', '0501234567'],
  ['phone, plain international', 'sms to +4915123456789', '+4915123456789'],
  ['card', 'card 4111 1111 1111 1111 exp 04/29', '4111 1111 1111 1111'],
  ['Amex', 'amex 378282246310005', '378282246310005'],
  ['IBAN, Germany', 'IBAN DE89 3704 0044 0532 0130 00', 'DE89 3704 0044 0532 0130 00'],
  ['IBAN, France', 'FR1420041010050500013M02606', 'FR1420041010050500013M02606'],
  ['US SSN', 'ssn 123-45-6789', '123-45-6789'],
  ['Spanish DNI', 'DNI 12345678Z', '12345678Z'],
  ['Algerian NIN', 'NIN: 998877665544332211', '998877665544332211'],
  ['Algerian NIN in Arabic', 'رقم التعريف الوطني: 112233445566778899', '112233445566778899'],
  ['Brazilian CPF', 'CPF 529.982.247-25', '529.982.247-25'],
  ['private IPv4', 'connect to 10.20.30.40:22', '10.20.30.40'],
  ['IPv6', 'from 2001:db8:85a3::8a2e:370:7334 port 22', '2001:db8:85a3::8a2e:370:7334'],
  ['MAC address', 'dev 3c:22:fb:4a:9b:01 up', '3c:22:fb:4a:9b:01'],
  ['Windows profile path', 'at C:\\Users\\sara.k\\app\\index.js', 'sara.k'],
  ['mac home path', 'open /Users/sarak/dev/x.py', 'sarak'],
];

export const mustKeep = [
  'اسم المستخدم يظهر في القائمة',
  'رقم الحساب يظهر في كشف الحساب', 'الهوية الوطنية موضوع الدرس', 'جواز السفر في الحقيبة', 'رمز التحقق يصلك برسالة نصية',
  'مفتاح الوصول إلى الباب',
  'الهاتف: معلومات الجهاز',
  'الاسم المستخدم في المثال',
  'const password = process.env.DB_PASSWORD;', 'password: string;', 'token = getToken()', 'max_tokens: 4096',
  'if (!apiKey) throw new Error("API key is required");', 'API_KEY=${API_KEY}', 'api_key: <your-api-key>',
  'commit 9fceb02d0ae598e95dc970b74767f19372d61af8', 'uuid 550e8400-e29b-41d4-a716-446655440000',
  '2024-01-15T10:32:11.123Z INFO started in 1234567 ms', 'version 1.2.3.4 of the driver', 'Chrome/120.0.0.0 Safari/537.36',
  'listening on 127.0.0.1:3000', 'std::vector<std::string>', 'git clone git@github.com:owner/repo.git',
  'order 1234567890123456 shipped', 'tracking number 998877665544332211', '3.14159265358979', 'icon@2x.png', '@types/node@20.11.5', 'npm i react@18.2.0',
  'sha512-9nEI2XUGMIIXBWzXMh4FyW0yUhVGVvZ0qJ8q6Y2l1Q==', 'color: #1a2b3c;', 'The password field is empty.',
  'Reset your password: click the link below', 'tokenizer: gpt2', 'token_type: bearer', 'secretName: my-app-tls',
  'Forgot password? Contact support', '/home/user/project', 'C:\\Users\\Public\\file.txt', 'port 5432, timeout 30000',
  'grid 100 200 300 400', 'SELECT id, password FROM users WHERE id = 1', 'passwordField.setText("")', '12:30:45 10:20:30',
  'pwd: /var/www', 'auth: true', 'Access token: expired', 'ISBN 978-3-16-148410-0', 'v10.0.19045.3803',
];
