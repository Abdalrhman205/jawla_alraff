<?php

use Illuminate\Support\Facades\Route;

Route::redirect('/', '/app/');

// The interface is a static build in public/build. There must be no public/app folder, or the web server answers these addresses itself. Any address inside it opens the same page, and the browser picks the screen.
Route::get('/app/{path?}', function () {
    $index = public_path('build/index.html');
    abort_unless(is_file($index), 503, 'لم تُبنَ الواجهة بعد. شغّل npm run build داخل مجلد web.');

    return response()->file($index, ['Cache-Control' => 'no-cache']);
})->where('path', '.*');
