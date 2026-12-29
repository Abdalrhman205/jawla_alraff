<?php

namespace App\Services;

use App\Enums\VisitStatus;
use App\Models\User;
use App\Models\Visit;
use App\Models\VisitItem;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

/**
 * Items already expired or expiring within three months, nearest first.
 * Only the latest count of an item in a store is used, so stock that was replaced drops off the list.
 */
class Expiring
{
    private const MONTHS = 3;

    public static function limit(): string
    {
        return today()->addMonthsNoOverflow(self::MONTHS)->toDateString();
    }

    /** @param array<string, mixed> $filters */
    public function query(User $viewer, array $filters = []): Builder
    {
        $visits = Visit::visibleTo($viewer)->where('status', '!=', VisitStatus::Draft)->team($filters);

        return VisitItem::select('visit_items.*')->latestIn($visits)->where('is_available', true)
            // A plain comparison, so the index on the date is used.
            ->where('expires_on', '<', today()->addMonthsNoOverflow(self::MONTHS)->addDay()->toDateString());
    }

    /** @param array<string, mixed> $filters */
    public function rows(User $viewer, array $filters = []): Collection
    {
        return $this->query($viewer, $filters)
            ->with('product:id,code,name,packing,image_path', 'visit:id,store_id,rep_id,visited_on,status',
                'visit.store:id,name,market', 'visit.rep:id,name', 'visit.photos')
            ->orderBy('expires_on')->get()
            ->map(fn (VisitItem $item) => [
                'product' => $item->product,
                'store' => $item->visit->store,
                'rep' => $item->visit->rep,
                'visit_id' => $item->visit_id,
                'visited_on' => $item->visit->visited_on->toDateString(),
                'box_qty' => $item->box_qty,
                'carton_qty' => $item->carton_qty,
                'expires_on' => $item->expires_on->toDateString(),
                'days_left' => (int) today()->diffInDays($item->expires_on, false),
                'is_expired' => $item->expires_on->lt(today()),
                'photo_ids' => $item->visit->photos->where('product_id', $item->product_id)->pluck('id')->values(),
            ]);
    }
}
