# خادم جولة الرف

Laravel 13 مع MySQL أو MariaDB. يحتاج PHP 8.3 أو أحدث، ولا يحتاج Node ولا عامل طوابير.

## التشغيل على جهازك

```bash
composer install
cp .env.example .env      # ثم اكتب بيانات قاعدة البيانات
php artisan key:generate
php artisan migrate --seed
php artisan storage:link
php artisan serve
```

في بيئة `local` تُضاف حسابات تجريبية (`gm1` و`mgr1` و`sup1` و`rep1`)، وكلمة مرورها موجودة في `database/seeders/DemoSeeder.php`.
لا تُضاف هذه الحسابات في أي بيئة أخرى.

## النشر على الاستضافة

- ابنِ الواجهة على جهازك أولًا (انظر `web/README.md`). تُكتب في `server/public/build` وتُرفع مع الخادم.
- امتدادات PHP المطلوبة: `zip` و`gd` و`mbstring` (لملفات Excel وPDF). ملف شهر لفريق كبير يحتاج إلى نحو 256 ميغابايت من الذاكرة، والتطبيق يطلب رفع الحد بنفسه.
- وجّه النطاق الفرعي إلى مجلد `server/public` فقط، لا إلى `server`.
- في `.env`: ‏`APP_ENV=production` و`APP_DEBUG=false` و`SESSION_SECURE_COOKIE=true`، و`SANCTUM_STATEFUL_DOMAINS` باسم النطاق الفرعي.
- `composer install --no-dev --optimize-autoloader` ثم `php artisan migrate --seed --force`.
- أنشئ أول حساب: `php artisan jawla:general-manager USERNAME "الاسم"`، ثم يضيف كل مسؤول الحسابات التي تحته.
- صور الزيارات خاصة في `storage/app/private` ويجب أن يشملها النسخ الاحتياطي مع قاعدة البيانات.

## الأدوار

| الدور | القيمة | يتبع |
| --- | --- | --- |
| مندوب | `rep` | مشرف |
| مشرف | `supervisor` | مدير |
| مدير | `manager` | مدير عام |
| مدير عام | `general_manager` | لا أحد |

حالات التقرير: `draft` ← `submitted` ← (`returned` أو `approved`) ← `raised` ← `seen`. تتغير الحالة في `app/Services/VisitWorkflow.php` فقط.

## الاختبارات

```bash
php artisan test
```

الأصناف في `database/data/catalog.json`. ‏`image_needs_review` تعني أن الصورة رُبطت آليًا بتطابق ضعيف وتحتاج مراجعة.
