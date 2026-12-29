<?php

namespace App\Models;

use App\Enums\Role;
use App\Enums\VisitStatus;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['id', 'rep_id', 'supervisor_id', 'store_id', 'company_id', 'visited_on', 'phone', 'status', 'latitude', 'longitude', 'submitted_at'])]
class Visit extends Model
{
    use HasUuids;

    protected $attributes = ['status' => 'draft'];

    protected function casts(): array
    {
        return [
            'status' => VisitStatus::class,
            'visited_on' => 'date:Y-m-d',
            'submitted_at' => 'datetime',
            'latitude' => 'float',
            'longitude' => 'float',
        ];
    }

    public function rep(): BelongsTo
    {
        return $this->belongsTo(User::class, 'rep_id');
    }

    public function supervisor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'supervisor_id');
    }

    public function store(): BelongsTo
    {
        return $this->belongsTo(Store::class);
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    public function items(): HasMany
    {
        return $this->hasMany(VisitItem::class);
    }

    public function photos(): HasMany
    {
        return $this->hasMany(VisitPhoto::class);
    }

    public function statusChanges(): HasMany
    {
        return $this->hasMany(VisitStatusChange::class)->orderBy('id');
    }

    /** Reports the viewer may read. Drafts belong to the rep alone until they are sent. */
    public function scopeVisibleTo(Builder $query, User $viewer): void
    {
        match ($viewer->role) {
            Role::GeneralManager => $query->where('status', '!=', VisitStatus::Draft),
            Role::Manager => $query->whereIn('status', VisitStatus::visibleToManager())
                ->whereIn('supervisor_id', User::select('id')->where('manager_id', $viewer->id)),
            Role::Supervisor => $query->where('supervisor_id', $viewer->id)->where('status', '!=', VisitStatus::Draft),
            Role::Rep => $query->where('rep_id', $viewer->id),
        };
    }

    /** @param array{supervisor_id?: ?int, rep_id?: ?int, company_id?: ?int} $filters */
    public function scopeTeam(Builder $query, array $filters): void
    {
        foreach (['supervisor_id', 'rep_id', 'company_id'] as $column) {
            $query->when($filters[$column] ?? null, fn ($q, $value) => $q->where($column, $value));
        }
    }
}
