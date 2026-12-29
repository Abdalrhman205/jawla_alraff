<?php

namespace App\Http\Controllers\Api;

use App\Enums\Role;
use App\Enums\VisitStatus;
use App\Http\Controllers\Controller;
use App\Models\Assignment;
use App\Models\Store;
use App\Models\User;
use App\Models\Visit;
use Illuminate\Http\Request;

class OverviewController extends Controller
{
    /** The supervisor's day: reports to review, and how far each rep has come. */
    public function __invoke(Request $request)
    {
        $supervisor = $request->user();
        $reps = User::role(Role::Rep)->where('manager_id', $supervisor->id)->where('is_active', true)->orderBy('name')->get(['id', 'name', 'phone']);
        $planned = Assignment::active()->whereIn('rep_id', $reps->modelKeys())->whereHas('store', fn ($q) => $q->where('is_active', true))->get()
            ->filter(fn ($a) => in_array(today()->dayOfWeek, $a->weekdays))->groupBy('rep_id');
        $sent = Visit::whereIn('rep_id', $reps->modelKeys())->whereDate('visited_on', today())
            ->whereNotIn('status', [VisitStatus::Draft, VisitStatus::Returned])->get(['rep_id', 'store_id', 'company_id', 'submitted_at'])->groupBy('rep_id');
        $key = fn ($row) => $row->store_id.'-'.$row->company_id;

        return [
            'waiting' => Visit::visibleTo($supervisor)->where('status', VisitStatus::Submitted)->count(),
            'unassigned_stores' => Store::visibleTo($supervisor)->where('is_active', true)->whereDoesntHave('assignments', fn ($q) => $q->active())->count(),
            'reps' => $reps->map(function ($rep) use ($planned, $sent, $key) {
                $visits = $sent->get($rep->id, collect());
                $stores = $planned->get($rep->id, collect())->map($key)->unique();

                return [
                    ...$rep->only('id', 'name', 'phone'),
                    'planned' => $stores->count(),
                    // Visits outside today's plan do not hide a planned store that was missed.
                    'done' => $stores->intersect($visits->map($key))->count(),
                    'sent' => $visits->count(),
                    'last_sent_at' => $visits->max('submitted_at'),
                ];
            })->values(),
        ];
    }
}
