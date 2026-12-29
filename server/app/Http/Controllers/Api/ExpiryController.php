<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\Expiring;
use Illuminate\Http\Request;

class ExpiryController extends Controller
{
    public function __invoke(Request $request, Expiring $expiring)
    {
        return $expiring->rows($request->user());
    }
}
