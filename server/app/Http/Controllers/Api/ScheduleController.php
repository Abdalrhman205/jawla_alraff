<?php

namespace App\Http\Controllers\Api;

use App\Enums\VisitStatus;
use App\Http\Controllers\Controller;
use App\Models\Visit;
use Illuminate\Http\Request;

class ScheduleController extends Controller
{
    /** The rep's stores: which are due today, and visits sent this month against the target. */
    public function __invoke(Request $request)
    {
        $rep = $request->user();
        $visits = Visit::where('rep_id', $rep->id)->whereDate('visited_on', '>=', today()->startOfMonth())
            ->orderByDesc('visited_on')->get(['id', 'store_id', 'company_id', 'visited_on', 'status'])
            ->groupBy(fn ($v) => $v->store_id.'-'.$v->company_id);

        return $rep->assignments()->active()->whereHas('store', fn ($q) => $q->where('is_active', true))
            ->with('store', 'company:id,code,name')->get()
            ->map(function ($a) use ($visits) {
                $mine = $visits->get($a->store_id.'-'.$a->company_id, collect());

                return [
                    'assignment_id' => $a->id,
                    'store' => $a->store->only('id', 'name', 'market', 'contact_name', 'phone'),
                    'company' => $a->company,
                    'weekdays' => $a->weekdays,
                    'due_today' => in_array(today()->dayOfWeek, $a->weekdays),
                    'monthly_target' => $a->monthly_target,
                    // A store with no visit, or only an unsent draft, is not counted as done.
                    'sent_this_month' => $mine->whereNotIn('status', [VisitStatus::Draft, VisitStatus::Returned])->count(),
                    'today' => $mine->filter(fn ($v) => $v->visited_on->isToday())->values(),
                ];
            })->values();
    }
}
