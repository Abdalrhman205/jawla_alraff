<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\ExpiryController;
use App\Http\Controllers\Api\MonthController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\Api\OverviewController;
use App\Http\Controllers\Api\ProductController;
use App\Http\Controllers\Api\ScheduleController;
use App\Http\Controllers\Api\StoreController;
use App\Http\Controllers\Api\UserController;
use App\Http\Controllers\Api\VisitController;
use App\Http\Controllers\Api\VisitPhotoController;
use App\Http\Controllers\Api\WeekController;
use Illuminate\Support\Facades\Route;

Route::post('login', [AuthController::class, 'login'])->middleware('throttle:login');

Route::middleware(['auth:sanctum', 'active'])->group(function () {
    Route::post('logout', [AuthController::class, 'logout']);
    Route::get('me', [AuthController::class, 'me']);
    Route::put('me/password', [AuthController::class, 'password']);
    Route::get('notifications', [NotificationController::class, 'index']);
    Route::post('notifications/read', [NotificationController::class, 'read']);

    Route::get('products', [ProductController::class, 'index']);
    Route::get('visits', [VisitController::class, 'index']);
    Route::get('visits/{visit}', [VisitController::class, 'show'])->whereUuid('visit');
    Route::get('photos/{photo}', [VisitPhotoController::class, 'show'])->whereUuid('photo');

    Route::middleware('role:rep')->group(function () {
        Route::get('schedule', ScheduleController::class);
        Route::get('week', WeekController::class);
        Route::put('visits/{visit}', [VisitController::class, 'save'])->whereUuid('visit');
        Route::delete('visits/{visit}', [VisitController::class, 'destroy'])->whereUuid('visit');
        Route::post('visits/{visit}/submit', [VisitController::class, 'submit'])->whereUuid('visit');
        Route::post('visits/{visit}/reopen', [VisitController::class, 'reopen'])->whereUuid('visit');
        Route::put('stores/{store}/location', [StoreController::class, 'locate'])->whereNumber('store');
        Route::post('visits/{visit}/photos', [VisitPhotoController::class, 'store'])->whereUuid('visit');
        Route::delete('photos/{photo}', [VisitPhotoController::class, 'destroy'])->whereUuid('photo');
    });

    Route::middleware('role:supervisor')->group(function () {
        Route::get('overview', OverviewController::class);
        Route::post('stores', [StoreController::class, 'store']);
        Route::post('stores/bulk', [StoreController::class, 'bulk']);
        Route::put('stores/{store}', [StoreController::class, 'update']);
        Route::post('stores/{store}/assignments', [StoreController::class, 'assign']);
        Route::delete('assignments/{assignment}', [StoreController::class, 'unassign']);
        Route::post('visits/{visit}/approve', [VisitController::class, 'approve'])->whereUuid('visit');
        Route::post('visits/{visit}/return', [VisitController::class, 'return'])->whereUuid('visit');
    });

    Route::post('visits/{visit}/raise', [VisitController::class, 'raise'])->whereUuid('visit')->middleware('role:manager');
    Route::post('visits/{visit}/seen', [VisitController::class, 'seen'])->whereUuid('visit')->middleware('role:general_manager');

    Route::middleware('role:supervisor|manager|general_manager')->group(function () {
        Route::get('users', [UserController::class, 'index']);
        Route::get('stores', [StoreController::class, 'index']);
        Route::get('expiring', ExpiryController::class);
    });

    Route::middleware('role:manager|general_manager')->group(function () {
        Route::get('month', [MonthController::class, 'show']);
        Route::get('month.{format}', [MonthController::class, 'export'])->whereIn('format', ['xlsx', 'pdf']);
    });

    Route::middleware('role:supervisor|general_manager')->group(function () {
        Route::post('products', [ProductController::class, 'store']);
        Route::put('products/{product}', [ProductController::class, 'update']);
        Route::post('products/{product}/image', [ProductController::class, 'image']);
    });

    Route::middleware('role:general_manager')->group(function () {
        Route::post('users', [UserController::class, 'store']);
        Route::put('users/{user}', [UserController::class, 'update']);
    });
});
