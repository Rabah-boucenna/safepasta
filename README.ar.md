# 🍝 SafePasta

[English](README.md) · **العربية**

**الصق أي شيء في الذكاء الاصطناعي بأمان.** يخفي SafePasta الأسرار والبيانات الشخصية في النصوص ولقطات الشاشة، ثم يعيد القيم الحقيقية إلى الإجابة. يعمل بالكامل دون اتصال: لا حسابات، ولا تتبع، ولا طلبات شبكية.

[![CI](https://github.com/Rabah-boucenna/safepasta/actions/workflows/ci.yml/badge.svg)](https://github.com/Rabah-boucenna/safepasta/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/safepasta.svg)](https://www.npmjs.com/package/safepasta)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D20.12-brightgreen.svg)](package.json)

## جرّبه الآن

- **[افتح صفحة الويب](https://rabah-boucenna.github.io/safepasta/)** — لا يتطلب أي تثبيت، وتعمل المعالجة محليًا في متصفحك.
- **Windows:** [نزّل SafePasta.exe](https://github.com/Rabah-boucenna/safepasta/releases/latest/download/SafePasta.exe) وافتحه؛ لا يوجد شيء لتثبيته.
- **VS Code:** [ثبّت SafePasta من المتجر](https://marketplace.visualstudio.com/items?itemName=rabah-boucenna.safepasta)، أو ابحث عن «SafePasta» في قسم الإضافات.
- **سطر الأوامر:** `npm install -g github:Rabah-boucenna/safepasta` (يتطلب [Node.js](https://nodejs.org) 20.12 أو أحدث وGit).

![عرض SafePasta](docs/demo.gif)

- **النصوص ولقطات الشاشة:** الأسرار والبيانات الشخصية، بما في ذلك البيانات الظاهرة داخل الصور.
- **لا يتطلب تغيير طريقة عملك:** انسخ كالمعتاد، واضغط مفتاحًا واحدًا، والصق.
- **قابل للتراجع:** تعود القيم الحقيقية إلى إجابة الذكاء الاصطناعي.
- **دون اتصال وخاص:** لا يغادر أي شيء جهازك.

## طريقة العمل

1. انسخ النص كالمعتاد.
2. اضغط `Ctrl+Alt+M` (في Windows) أو شغّل أمر `safepasta`؛ تُستبدل الأسرار والبيانات الشخصية بعناصر نائبة مثل `[API_KEY_1]` و`[EMAIL_1]`، وتُحفظ القيم الأصلية في خزنة محلية على جهازك.
3. الصق النص المحمي في أداة الذكاء الاصطناعي.
4. انسخ إجابة الذكاء الاصطناعي واضغط `Ctrl+Alt+U` أو شغّل `safepasta back` لاستعادة القيم الحقيقية محليًا.

## وكلاء البرمجة بالذكاء الاصطناعي

يفتح Claude Code وCodex وCursor وغيرها من الوكلاء الملفات بأنفسهم. تعلّم [مهارة SafePasta](skills/safepasta/SKILL.md) هذه الوكلاء إخفاء الأسرار أولًا، والعمل بالعناصر النائبة، ثم إعادة القيم الحقيقية دون الاطلاع عليها. ثبّت نسخة سطر الأوامر أولًا، ثم:

```sh
npx skills add Rabah-boucenna/safepasta
```

أداة التثبيت هذه مشروع منفصل وتتطلب Node.js 22.20 أو أحدث. يمكنك أيضًا نسخ مجلد `skills/safepasta` إلى مجلد مهارات الوكيل، مثل `~/.claude/skills` في Claude Code.

**المهارة تعليمة، وليست قفلًا.** ما زال بإمكان الوكيل فتح ملف مباشرة. للملفات التي يجب ألا يراها أبدًا، احظرها أيضًا في إعدادات الوكيل نفسه، أو أعطه نسخة آمنة: `safepasta cloak config.yml --out safe.yml`.

## التثبيت

**تطبيق Windows:** [نزّل SafePasta.exe](https://github.com/Rabah-boucenna/safepasta/releases/latest/download/SafePasta.exe) وافتحه. لا يوجد شيء لتثبيته. التطبيق غير موقّع رقميًا، لذا قد يحذّرك Windows في المرة الأولى. يمكنك مقارنته مع [بصمات التحقق](https://github.com/Rabah-boucenna/safepasta/releases/latest/download/SHA256SUMS.txt)، أو استخدام نسخة سطر الأوامر أدناه.

**VS Code:** [ثبّت SafePasta من المتجر](https://marketplace.visualstudio.com/items?itemName=rabah-boucenna.safepasta)، أو ابحث عن «SafePasta» في قسم الإضافات. للمحررات الأخرى المبنية على VS Code، يوجد [ملف .vsix](https://github.com/Rabah-boucenna/safepasta/releases/latest/download/safepasta-vscode.vsix). اضغط `Ctrl+Alt+Shift+M` للنسخ الآمن و`Ctrl+Alt+Shift+U` للصق إجابة بالقيم الحقيقية. [مزيد عن الإضافة](extension/README.md)

**سطر الأوامر في Windows وmacOS وLinux:** تحتاج إلى [Node.js](https://nodejs.org) 20.12 أو أحدث وGit.

```sh
npm install -g github:Rabah-boucenna/safepasta
safepasta start   # Windows: تطبيق شريط النظام نفسه
```

| | Windows | macOS وLinux |
|---|---|---|
| إخفاء ما نسخته | `Ctrl+Alt+M` | `safepasta` |
| استعادة إجابة الذكاء الاصطناعي | `Ctrl+Alt+U` | `safepasta back` |
| لقطات الشاشة | `Ctrl+Alt+M` | غير متاح بعد |

إذا كان برنامج آخر يستخدم مفتاحًا بالفعل، فسيختار SafePasta مفتاحًا حرًا ويخبرك به. في macOS وLinux، اربط الأمرين باختصارات لوحة المفاتيح.

تعمل [صفحة الويب](https://rabah-boucenna.github.io/safepasta/) أيضًا دون اتصال: احفظها وافتح الملف.

## الاستخدام في السكربتات

```sh
safepasta cloak app.log                 # الإخراج إلى الطرفية
safepasta cloak app.log --out safe.log  # الكتابة إلى ملف
cat app.log | safepasta cloak | llm "ما الخطأ هنا؟" | safepasta restore
safepasta check app.log                 # عرض ما سيُخفى، دون تغيير أي شيء
safepasta vault list                    # عرض الخزنة
safepasta vault clear                   # حذفها
```

## ما الذي يخفيه؟

**الأسرار:** مفاتيح API ورموز أكثر من 25 خدمة (OpenAI وAnthropic وGoogle وAWS وGitHub وStripe وSlack وغيرها)، والمفاتيح الخاصة، ورموز JWT، وكلمات المرور في روابط URL وملفات الإعدادات والأوامر والترويسات.

**البيانات الشخصية:** عناوين البريد الإلكتروني، وأرقام الهواتف وبطاقات الدفع، وأرقام IBAN، وعناوين IP وMAC، واسم المستخدم في مسارات الملفات، وأرقام الهوية من الولايات المتحدة والمملكة المتحدة وفرنسا وإسبانيا وإيطاليا والبرازيل والجزائر.

**كلماتك الخاصة:** لا يمكن تخمين الأشخاص والشركات والمشاريع بموثوقية، لذا اذكرهم في `~/.safepasta/config.json`:

```json
{
  "words": ["Acme Corp", "Project Falcon"],
  "patterns": [{ "type": "TICKET", "regex": "PROJ-\\d+" }],
  "allow": ["support@example.com"]
}
```

## ما مدى دقته؟

كتبنا هذه العينات بأنفسنا وضبطنا القواعد عليها، لذا توقّع أن يكون النص الحقيقي أصعب. يطبع كلا الاختبارين كل خطأ.

| | أُخفي | تُرك النص غير الضار كما هو |
|---|---|---|
| النص (`npm run bench`) | 75 من 75 | 45 من 45 من المشابهات المخادعة |
| لقطات الشاشة (`python bench/screenshots.py`) | 277 من 284 | 63 من 64 سطرًا عاديًا، و60 من 164 من المشابهات المخادعة |

الحماية ليست ضمانًا مطلقًا: راجع الناتج دائمًا قبل مشاركته، خصوصًا إذا كان يحتوي على بيانات شديدة الحساسية.

## الخصوصية والأمان

- تتم المعالجة محليًا، ولا يُرسل النص أو الصور إلى خادم تابع للمشروع.
- تُحفظ الخزنة على جهازك، ويمكنك حذفها بأمر `safepasta vault clear`.
- للإبلاغ عن ثغرة أمنية، راجع [SECURITY.md](SECURITY.md) بدلًا من فتح قضية عامة.

## التطوير والمساهمة

```sh
git clone https://github.com/Rabah-boucenna/safepasta.git
cd safepasta
npm install
npm test
```

المساهمات مرحب بها: إصلاح الأخطاء، وتحسين الكشف، وإضافة أمثلة، وترجمة التوثيق. راجع [CONTRIBUTING.md](CONTRIBUTING.md) قبل إرسال طلب سحب (Pull Request)، و[التوثيق](docs/) و[سجل التغييرات](docs/CHANGELOG.md) لمزيد من التفاصيل.

## الترخيص

يُوزَّع هذا المشروع بموجب رخصة [MIT](LICENSE).
