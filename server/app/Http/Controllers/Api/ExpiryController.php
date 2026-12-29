<?php

namespace App\Http\Controllers\Api;

use App\Enums\VisitStatus;
use App\Http\Controllers\Controller;
use App\Models\Visit;
use App\Models\VisitItem;
use Illuminate\Http\Request;

class ExpiryController extends Controller
{
    private const MONTHS = 3;

    /**
     * Items already expired or expiring within three months, nearest first.
     * Only the latest count of an item in a store is used, so stock that was replaced drops off the list.
     */
    public function __invoke(Request $request)
    {
        $visible = Visit::visibleTo($request->user())->where('status', '!=', VisitStatus::Draft)->select('id');

        return VisitItem::query()
            ->whereIn('visit_id', $visible)
            ->where('is_available', true)
            ->whereDate('expires_on', '<=', today()->addMonthsNoOverflow(self::MONTHS))
            ->whereNotExists(fn ($q) => $q->from('visit_items as newer')
                ->join('visits as nv', 'nv.id', '=', 'newer.visit_id')
                ->join('visits as cv', 'cv.id', '=', 'visit_items.visit_id')
                ->whereColumn('newer.product_id', 'visit_items.product_id')
                ->whereColumn('nv.store_id', 'cv.store_id')
                ->where('nv.status', '!=', VisitStatus::Draft->value)
                ->where(fn ($q) => $q->whereColumn('nv.visited_on', '>', 'cv.visited_on')
                    ->orWhere(fn ($q) => $q->whereColumn('nv.visited_on', 'cv.visited_on')->whereColumn('nv.submitted_at', '>', 'cv.submitted_at'))))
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
