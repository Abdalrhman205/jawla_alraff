<?php

namespace App\Models;

use App\Enums\Role;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['supervisor_id', 'name', 'market', 'contact_name', 'phone', 'latitude', 'longitude', 'is_active'])]
class Store extends Model
{
    protected $attributes = ['is_active' => true];

    protected function casts(): array
    {
        return ['is_active' => 'boolean', 'latitude' => 'float', 'longitude' => 'float'];
    }

    public function supervisor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'supervisor_id');
    }

    public function assignments(): HasMany
    {
        return $this->hasMany(Assignment::class);
    }

    public function visits(): HasMany
    {
        return $this->hasMany(Visit::class);
    }

    public function scopeVisibleTo(Builder $query, User $viewer): void
    {
        match ($viewer->role) {
            Role::GeneralManager => null,
            Role::Manager => $query->whereIn('supervisor_id', User::select('id')->where('manager_id', $viewer->id)),
            Role::Supervisor => $query->where('supervisor_id', $viewer->id),
            Role::Rep => $query->whereHas('assignments', fn ($q) => $q->where('rep_id', $viewer->id)->active()),
        };
    }
}
