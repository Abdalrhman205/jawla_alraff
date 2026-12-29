<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Ends an open session as soon as its account is suspended. */
class EnsureActive
{
    public function handle(Request $request, Closure $next): Response
    {
        abort_unless($request->user()->is_active, 403, 'هذا الحساب موقوف.');

        return $next($request);
    }
}
