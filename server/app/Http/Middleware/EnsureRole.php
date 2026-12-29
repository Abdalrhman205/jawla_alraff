<?php

namespace App\Http\Middleware;

use App\Enums\Role;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureRole
{
    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        abort_unless($request->user()->hasRole(...array_map(Role::from(...), $roles)), 403, 'ليست لديك صلاحية لهذا الإجراء.');

        return $next($request);
    }
}
