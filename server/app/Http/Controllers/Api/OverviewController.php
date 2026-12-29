<?php

namespace App\Http\Controllers\Api;

use App\Enums\Role;
use App\Enums\VisitStatus;
use App\Http\Controllers\Controller;
use App\Models\Store;
use App\Models\User;
use App\Models\Visit;
use App\Services\TeamDay;
use Illuminate\Http\Request;

class OverviewController extends Controller
{
    /** The supervisor's day: reports to review, and how far each rep has come. */
    public function __invoke(Request $request, TeamDay $day)
    {
        $supervisor = $request->user();
        $reps = User::role(Role::Rep)->where('manager_id', $supervisor->id)->where('is_active', true)->orderBy('name')->get(['id', 'name', 'phone']);
        $today = $day->for($reps->pluck('id'));

        return [
            'waiting' => Visit::visibleTo($supervisor)->where('status', VisitStatus::Submitted)->count(),
            'unassigned_stores' => Store::visibleTo($supervisor)->where('is_active', true)->whereDoesntHave('assignments', fn ($q) => $q->active())->count(),
            'reps' => $reps->map(fn ($rep) => [...$rep->only('id', 'name', 'phone'), ...$today[$rep->id]])->values(),
        ];
    }
}
