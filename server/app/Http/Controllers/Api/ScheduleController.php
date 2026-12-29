<?php

namespace App\Http\Controllers\Api;

use App\Enums\VisitStatus;
use App\Http\Controllers\Controller;
use App\Models\Assignment;
use App\Models\Visit;
use Illuminate\Http\Request;

class ScheduleController extends Controller
{
    /** The rep's stores: which are due today, and visits sent this month against the target. */
    public function __invoke(Request $request)
    {
        $rep = $request->user();
        $visits = Visit::where('rep_id', $rep->id)->whereDate('visited_on', '>=', today()->startOfMonth())
            ->orderByDesc('visited_on')->orderByDesc('submitted_at')->get(['id', 'store_id', 'company_id', 'visited_on', 'status', 'submitted_at'])
            ->groupBy(fn ($v) => $v->store_id.'-'.$v->company_id);

        return $rep->assignments()->active()->whereHas('store', fn ($q) => $q->where('is_active', true))
            ->with('store', 'company:id,code,name')->get()
            ->map(function ($a) use ($visits) {
                $mine = $visits->get($a->store_id.'-'.$a->company_id, collect());

                return [
                    'assignment_id' => $a->id,
                    'store' => $a->store->only('id', 'name', 'market', 'contact_name', 'phone', 'latitude', 'longitude'),
                    'company' => $a->company,
                    'weekdays' => $a->weekdays,
                    'due_today' => in_array(today()->dayOfWeek, $a->weekdays),
                    'monthly_target' => $a->monthly_target,
                    // One visit counts once, from the first time it is sent. Returning, reopening or resending it changes nothing.
                    'sent_this_month' => $mine->whereNotNull('submitted_at')->count(),
                    'last_visit' => $this->lastVisit($a),
                    'today' => $mine->filter(fn ($v) => $v->visited_on->isToday())->values(),
                ];
            })->values();
    }

    /** The latest report sent for this store and company, by any rep, so the phone can show it while offline. */
    private function lastVisit(Assignment $assignment): ?array
    {
        $visit = Visit::where('store_id', $assignment->store_id)->where('company_id', $assignment->company_id)
            ->where('status', '!=', VisitStatus::Draft)->with('items')
            ->orderByDesc('visited_on')->orderByDesc('submitted_at')->first();

        return $visit ? [
            'id' => $visit->id,
            'visited_on' => $visit->visited_on->toDateString(),
            'items' => $visit->items->map->only('product_id', 'is_available', 'box_qty', 'carton_qty')->values(),
        ] : null;
    }
}
