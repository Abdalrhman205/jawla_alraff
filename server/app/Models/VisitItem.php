<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['visit_id', 'product_id', 'is_available', 'box_qty', 'carton_qty', 'expires_on', 'note'])]
class VisitItem extends Model
{
    protected function casts(): array
    {
        return ['is_available' => 'boolean', 'expires_on' => 'date:Y-m-d'];
    }

    public function visit(): BelongsTo
    {
        return $this->belongsTo(Visit::class);
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    /** Of the given visits, only the newest count of each item in each store. */
    public function scopeLatestIn(Builder $query, Builder $visits): void
    {
        // The conditions on visits are repeated in both places, not looked up by id: over months of visits that is the difference between a moment and a minute.
        $scope = $visits->toBase();
        $newer = (clone $visits)->from('visits as nv')->join('visit_items as newer', 'newer.visit_id', '=', 'nv.id')
            ->whereColumn('newer.product_id', 'visit_items.product_id')
            ->whereColumn('nv.store_id', 'cv.store_id')
            ->where(fn ($q) => $q->whereColumn('nv.visited_on', '>', 'cv.visited_on')
                ->orWhere(fn ($q) => $q->whereColumn('nv.visited_on', 'cv.visited_on')->whereColumn('nv.submitted_at', '>', 'cv.submitted_at')));
        $query->join('visits as cv', 'cv.id', '=', 'visit_items.visit_id')
            ->mergeWheres($scope->wheres, $scope->getRawBindings()['where'])->whereNotExists($newer->toBase());
    }
}
