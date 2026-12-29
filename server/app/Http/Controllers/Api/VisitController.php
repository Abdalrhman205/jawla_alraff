<?php

namespace App\Http\Controllers\Api;

use App\Enums\Role;
use App\Enums\VisitStatus;
use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Models\Visit;
use App\Services\VisitWorkflow;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

class VisitController extends Controller
{
    public function __construct(private VisitWorkflow $workflow) {}

    public function index(Request $request)
    {
        $filters = $request->validate([
            // One status, or several separated by commas.
            'status' => ['string', 'max:100'],
            'store_id' => ['integer'],
            'rep_id' => ['integer'],
            'supervisor_id' => ['integer'],
            'company_id' => ['integer'],
            'from' => ['date_format:Y-m-d'],
            'to' => ['date_format:Y-m-d'],
        ]);
        $query = Visit::visibleTo($request->user())
            ->with('store:id,name,market', 'rep:id,name', 'supervisor:id,name', 'company:id,name')
            ->withCount(['items', 'photos', 'items as missing_count' => fn ($q) => $q->where('is_available', false)])
            ->when($filters['status'] ?? null, fn ($q, $value) => $q->whereIn('status', explode(',', $value)));

        foreach (['store_id', 'rep_id', 'supervisor_id', 'company_id'] as $column) {
            $query->when($filters[$column] ?? null, fn ($q, $value) => $q->where($column, $value));
        }

        return $query->when($filters['from'] ?? null, fn ($q, $d) => $q->whereDate('visited_on', '>=', $d))
            ->when($filters['to'] ?? null, fn ($q, $d) => $q->whereDate('visited_on', '<=', $d))
            ->orderByDesc('visited_on')->orderByDesc('created_at')->paginate(50);
    }

    public function show(Request $request, string $visit)
    {
        return $this->full(Visit::visibleTo($request->user())->findOrFail($visit));
    }

    /** Saves the whole draft under an id made on the phone. Sending it again replaces it and never duplicates it. */
    public function save(Request $request, string $id)
    {
        $rep = $request->user();
        $data = $request->validate([
            'store_id' => ['required', 'integer'],
            'company_id' => ['required', 'integer'],
            'visited_on' => ['required', 'date_format:Y-m-d', 'before_or_equal:tomorrow'],
            'phone' => ['nullable', 'string', 'max:30'],
            'latitude' => ['nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180'],
            'items' => ['present', 'array', 'max:1000'],
            'items.*.product_id' => ['required', 'integer', 'distinct'],
            'items.*.is_available' => ['required', 'boolean'],
            'items.*.box_qty' => ['nullable', 'integer', 'between:0,100000'],
            'items.*.carton_qty' => ['nullable', 'integer', 'between:0,100000'],
            'items.*.expires' => ['nullable', 'date_format:Y-m'],
            'items.*.note' => ['nullable', 'string', 'max:500'],
        ]);
        abort_unless($rep->manager_id, 422, 'لا يوجد مشرف مرتبط بحسابك.');

        $visit = DB::transaction(function () use ($data, $id, $rep) {
            $visit = Visit::lockForUpdate()->find($id);

            if ($visit) {
                abort_unless($visit->rep_id === $rep->id, 404);
                abort_unless($visit->status->editableByRep(), 409, 'أُرسل هذا التقرير ولا يمكن تعديله.');
                if ($visit->store_id !== $data['store_id'] || $visit->company_id !== $data['company_id']) {
                    throw ValidationException::withMessages(['store_id' => 'لا يمكن تغيير محل الزيارة أو شركتها.']);
                }
            } else {
                $assigned = $rep->assignments()->active()->where('store_id', $data['store_id'])
                    ->where('company_id', $data['company_id'])->exists();
                abort_unless($assigned, 403, 'هذا المحل غير معيّن لك.');
                $visit = new Visit(['id' => $id, 'rep_id' => $rep->id, 'supervisor_id' => $rep->manager_id]);
            }

            $ids = array_column($data['items'], 'product_id');
            if (Product::where('company_id', $data['company_id'])->whereIn('id', $ids)->count() !== count($ids)) {
                throw ValidationException::withMessages(['items' => 'في القائمة صنف لا يتبع هذه الشركة.']);
            }

            $visit->fill(collect($data)->except('items')->all())->save();
            $visit->items()->delete();
            $visit->items()->createMany(array_map(fn ($item) => $this->item($item), $data['items']));

            return $visit;
        });

        return $this->full($visit);
    }

    /** Only a draft that was never sent can be deleted. Repeating the request is harmless. */
    public function destroy(Request $request, string $id)
    {
        $paths = DB::transaction(function () use ($request, $id) {
            $visit = Visit::where('rep_id', $request->user()->id)->lockForUpdate()->find($id);
            if (! $visit) {
                return [];
            }
            abort_unless($visit->status === VisitStatus::Draft && ! $visit->submitted_at, 409, 'لا يمكن حذف تقرير أُرسل من قبل.');
            $paths = $visit->photos()->pluck('path')->all();
            $visit->delete();

            return $paths;
        });
        Storage::disk('local')->delete($paths);

        return response()->noContent();
    }

    public function submit(Request $request, string $visit)
    {
        return $this->full($this->workflow->submit($this->find($request, $visit), $request->user()));
    }

    public function reopen(Request $request, string $visit)
    {
        return $this->full($this->workflow->reopen($this->find($request, $visit), $request->user()));
    }

    public function approve(Request $request, string $visit)
    {
        return $this->full($this->workflow->approve($this->find($request, $visit), $request->user(), $this->note($request)));
    }

    public function return(Request $request, string $visit)
    {
        $reason = $request->validate(['note' => ['required', 'string', 'max:1000']])['note'];

        return $this->full($this->workflow->return($this->find($request, $visit), $request->user(), $reason));
    }

    public function raise(Request $request, string $visit)
    {
        return $this->full($this->workflow->raise($this->find($request, $visit), $request->user(), $this->note($request)));
    }

    public function seen(Request $request, string $visit)
    {
        return $this->full($this->workflow->markSeen($this->find($request, $visit), $request->user()));
    }

    private function find(Request $request, string $id): Visit
    {
        return Visit::visibleTo($request->user())->findOrFail($id);
    }

    private function note(Request $request): ?string
    {
        return $request->validate(['note' => ['nullable', 'string', 'max:1000']])['note'] ?? null;
    }

    /** A missing item keeps its note only. Expiry is given as a month and means that month's last day. */
    private function item(array $item): array
    {
        $available = (bool) $item['is_available'];
        $expires = $item['expires'] ?? null;

        return [
            'product_id' => $item['product_id'],
            'is_available' => $available,
            'box_qty' => $available ? $item['box_qty'] ?? null : null,
            'carton_qty' => $available ? $item['carton_qty'] ?? null : null,
            'expires_on' => $available && $expires ? CarbonImmutable::createFromFormat('!Y-m', $expires)->endOfMonth()->toDateString() : null,
            'note' => $item['note'] ?? null,
        ];
    }

    private function full(Visit $visit): Visit
    {
        $visit->load('store', 'company:id,code,name', 'rep:id,name,phone', 'supervisor:id,name,phone',
            'items.product:id,code,name,packing,image_path', 'photos', 'statusChanges.user:id,name');
        // A comment written for the next level up is not shown to the levels below its author.
        $hidden = match (request()->user()->role) {
            Role::Rep => ['approved', 'raised'],
            Role::Supervisor => ['raised'],
            default => [],
        };
        $visit->statusChanges->whereIn('to_status', $hidden)->each(fn ($change) => $change->note = null);

        return $visit;
    }
}
