<?php

namespace App\Http\Controllers\Api;

use App\Enums\VisitStatus;
use App\Http\Controllers\Controller;
use App\Models\Visit;
use Carbon\CarbonInterface;
use Illuminate\Http\Request;

class WeekController extends Controller
{
    /** What the rep has sent since Saturday, and what it says about the shelves. */
    public function __invoke(Request $request)
    {
        $from = today()->startOfWeek(CarbonInterface::SATURDAY);
        $limit = today()->addMonthsNoOverflow(3)->toDateString();
        $near = fn ($item) => $item->is_available && $item->expires_on && $item->expires_on->toDateString() <= $limit;

        $visits = Visit::where('rep_id', $request->user()->id)->whereDate('visited_on', '>=', $from)
            ->whereNotIn('status', [VisitStatus::Draft, VisitStatus::Returned])
            ->with('store:id,name', 'items.product:id,code,name,packing,image_path')
            ->orderByDesc('visited_on')->orderByDesc('submitted_at')->get();

        // A store visited twice in the week shows only what the later visit found.
        $latest = $visits->flatMap(fn ($v) => $v->items->map(fn ($item) => ['item' => $item, 'store' => $v->store]))
            ->unique(fn ($r) => $r['store']->id.'-'.$r['item']->product_id);

        return [
            'from' => $from->toDateString(),
            'visits' => $visits->map(fn ($v) => [
                ...$v->only('id', 'store_id', 'company_id', 'status'),
                'visited_on' => $v->visited_on->toDateString(),
                'counted' => $v->items->count(),
                'missing' => $v->items->where('is_available', false)->count(),
                'near' => $v->items->filter($near)->count(),
                'boxes' => (int) $v->items->sum('box_qty'),
                'cartons' => (int) $v->items->sum('carton_qty'),
            ])->values(),
            'missing' => $latest->reject(fn ($r) => $r['item']->is_available)->groupBy(fn ($r) => $r['item']->product_id)
                ->map(fn ($rows) => ['product' => $rows[0]['item']->product, 'stores' => $rows->pluck('store.name')->values()])
                ->sortByDesc(fn ($r) => count($r['stores']))->values(),
            'near' => $latest->filter(fn ($r) => $near($r['item']))->sortBy(fn ($r) => $r['item']->expires_on)
                ->map(fn ($r) => ['product' => $r['item']->product, 'store' => $r['store']->name, 'expires_on' => $r['item']->expires_on->toDateString(), 'box_qty' => $r['item']->box_qty, 'carton_qty' => $r['item']->carton_qty])->values(),
        ];
    }
}
