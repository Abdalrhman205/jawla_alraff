<?php

use Illuminate\Support\Facades\Route;

// The interface arrives in the next phase; until then this confirms the server is up.
Route::get('/', fn () => response()->json(['app' => 'جولة الرف', 'status' => 'يعمل'], options: JSON_UNESCAPED_UNICODE));
