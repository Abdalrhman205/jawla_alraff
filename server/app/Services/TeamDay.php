<?php

namespace App\Services;

use App\Enums\VisitStatus;
use App\Models\Assignment;
use App\Models\Visit;
use Illuminate\Support\Collection;

/** How far each rep has come today against the stores planned for this weekday. */
class TeamDay
{
    /**
     * @param  Collection<int, int>  $repIds
     * @return Collection<int, array{planned: int, done: int, sent: int, last_sent_at: mixed}>
     */
    public function for(Collection $repIds): Collection
    {
        $planned = Assignment::active()->whereIn('rep_id', $repIds)->whereHas('store', fn ($q) => $q->where('is_active', true))->get()
            ->filter(fn ($a) => in_array(today()->dayOfWeek, $a->weekdays))->groupBy('rep_id');
        $sent = Visit::whereIn('rep_id', $repIds)->whereDate('visited_on', today())
            ->whereNotIn('status', [VisitStatus::Draft, VisitStatus::Returned])->get(['rep_id', 'store_id', 'company_id', 'submitted_at'])->groupBy('rep_id');
        $key = fn ($row) => $row->store_id.'-'.$row->company_id;

        return $repIds->mapWithKeys(function ($id) use ($planned, $sent, $key) {
            $visits = $sent->get($id, collect());
            $stores = $planned->get($id, collect())->map($key)->unique();

            return [$id => [
                'planned' => $stores->count(),
                // Visits outside today's plan do not hide a planned store that was missed.
                'done' => $stores->intersect($visits->map($key))->count(),
                'sent' => $visits->count(),
                'last_sent_at' => $visits->max('submitted_at'),
            ]];
        });
    }
}
