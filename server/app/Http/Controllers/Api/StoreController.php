<?php

namespace App\Http\Controllers\Api;

use App\Enums\Role;
use App\Http\Controllers\Controller;
use App\Models\Assignment;
use App\Models\Store;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class StoreController extends Controller
{
    public function index(Request $request)
    {
        return Store::visibleTo($request->user())
            ->with(['assignments' => fn ($q) => $q->active()->with('rep:id,name', 'company:id,name')])
            ->orderBy('name')->get();
    }

    public function store(Request $request)
    {
        return Store::create($this->validated($request) + ['supervisor_id' => $request->user()->id]);
    }

    public function update(Request $request, Store $store)
    {
        $this->authorizeStore($request, $store);
        $store->update($this->validated($request));

        return $store;
    }

    /** A rep standing in the store may record where it is, once. Later corrections are the supervisor's. */
    public function locate(Request $request, int $store)
    {
        $data = $request->validate([
            'latitude' => ['required', 'numeric', 'between:-90,90'],
            'longitude' => ['required', 'numeric', 'between:-180,180'],
        ]);

        return DB::transaction(function () use ($request, $store, $data) {
            $store = Store::visibleTo($request->user())->lockForUpdate()->findOrFail($store);
            abort_if($store->latitude !== null, 409, 'موقع هذا المحل محفوظ من قبل. اطلب من المشرف تعديله.');
            $store->update($data);

            return $store->only('id', 'latitude', 'longitude');
        });
    }

    /** Assigns the store to a rep for one company. An earlier assignment is closed, not deleted, so its history stays. */
    public function assign(Request $request, Store $store)
    {
        $this->authorizeStore($request, $store);
        $data = $request->validate([
            'rep_id' => ['required', Rule::in(User::role(Role::Rep)->where('manager_id', $request->user()->id)->where('is_active', true)->pluck('id'))],
            'company_id' => ['required', 'exists:companies,id'],
            // 0 = Sunday … 6 = Saturday
            'weekdays' => ['required', 'array', 'min:1'],
            'weekdays.*' => ['integer', 'between:0,6', 'distinct'],
            'monthly_target' => ['required', 'integer', 'between:1,60'],
        ]);

        return DB::transaction(function () use ($store, $data) {
            Store::lockForUpdate()->findOrFail($store->id);
            $store->assignments()->where('company_id', $data['company_id'])->whereNull('ends_on')->update(['ends_on' => today()]);

            return $store->assignments()->create($data + ['starts_on' => today()]);
        });
    }

    public function unassign(Request $request, Assignment $assignment)
    {
        $this->authorizeStore($request, $assignment->store);
        if (! $assignment->ends_on) {
            $assignment->update(['ends_on' => today()]);
        }

        return $assignment;
    }

    private function authorizeStore(Request $request, Store $store): void
    {
        abort_unless($store->supervisor_id === $request->user()->id, 404);
    }

    private function validated(Request $request): array
    {
        return $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'market' => ['nullable', 'string', 'max:255'],
            'contact_name' => ['nullable', 'string', 'max:255'],
            'phone' => ['nullable', 'string', 'max:30'],
            'latitude' => ['nullable', 'numeric', 'between:-90,90', 'required_with:longitude'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180', 'required_with:latitude'],
            'is_active' => ['boolean'],
        ]);
    }
}
