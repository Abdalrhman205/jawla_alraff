<?php

namespace App\Services;

use App\Enums\Role;
use App\Enums\VisitStatus;
use App\Models\Assignment;
use App\Models\Company;
use App\Models\Product;
use App\Models\User;
use App\Models\Visit;
use App\Models\VisitItem;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

/**
 * One month of the teams the viewer is responsible for.
 * How many visits were sent counts every sent report. What the shelves look like comes only from reports the viewer may read.
 */
class MonthReport
{
    public readonly CarbonImmutable $from;

    public readonly CarbonImmutable $to;

    private ?Collection $reps = null;

    private ?Collection $stores = null;

    private ?Collection $shelf = null;

    /** @param array{month?: ?string, supervisor_id?: ?int, rep_id?: ?int, company_id?: ?int} $filters */
    public function __construct(public readonly User $viewer, public readonly array $filters = [])
    {
        $this->from = isset($filters['month']) ? CarbonImmutable::createFromFormat('!Y-m', $filters['month']) : CarbonImmutable::today()->startOfMonth();
        $this->to = $this->from->endOfMonth()->startOfDay();
    }

    /** @return Collection<int, User> */
    public function reps(): Collection
    {
        return $this->reps ??= User::role(Role::Rep)->visibleTo($this->viewer)
            ->when($this->filters['supervisor_id'] ?? null, fn ($q, $id) => $q->where('manager_id', $id))
            ->when($this->filters['rep_id'] ?? null, fn ($q, $id) => $q->where('users.id', $id))
            ->with('manager:id,name')->orderBy('name')->get();
    }

    /** Every visit sent in the month, once each, however often it was returned. */
    private function sent(): Builder
    {
        return Visit::whereIn('rep_id', $this->reps()->pluck('id'))->whereNotNull('submitted_at')
            ->whereDate('visited_on', '>=', $this->from)->whereDate('visited_on', '<=', $this->to)
            ->when($this->filters['company_id'] ?? null, fn ($q, $id) => $q->where('company_id', $id));
    }

    /** The month's reports the viewer may open. */
    public function visits(): Builder
    {
        return Visit::visibleTo($this->viewer)->whereNotIn('status', [VisitStatus::Draft, VisitStatus::Returned])
            ->whereDate('visited_on', '>=', $this->from)->whereDate('visited_on', '<=', $this->to)->team($this->filters);
    }

    /** Each store still assigned at the end of the month, against its monthly target. The furthest behind comes first. */
    public function stores(): Collection
    {
        if ($this->stores) {
            return $this->stores;
        }
        $assignments = Assignment::whereIn('rep_id', $this->reps()->pluck('id'))->whereDate('starts_on', '<=', $this->to)
            ->where(fn ($q) => $q->whereNull('ends_on')->orWhereDate('ends_on', '>', $this->to))
            ->when($this->filters['company_id'] ?? null, fn ($q, $id) => $q->where('company_id', $id))
            ->whereHas('store', fn ($q) => $q->where('is_active', true))->with('store:id,name,market', 'company:id,name')->get();
        // Visits of an earlier rep still count for the store.
        $visits = Visit::whereIn('store_id', $assignments->pluck('store_id')->unique())->whereNotNull('submitted_at')
            ->whereDate('visited_on', '>=', $this->from)->whereDate('visited_on', '<=', $this->to)
            ->get(['store_id', 'company_id', 'visited_on'])->groupBy(fn ($v) => $v->store_id.'-'.$v->company_id);
        $reps = $this->reps()->keyBy('id');

        return $this->stores = $assignments->map(function ($a) use ($visits, $reps) {
            $mine = $visits->get($a->store_id.'-'.$a->company_id, collect());
            $rep = $reps[$a->rep_id];

            return [
                'store' => $a->store, 'company' => $a->company, 'rep' => $rep->only('id', 'name'), 'supervisor' => $rep->manager?->only('id', 'name'),
                'sent' => $mine->count(), 'required' => $a->monthly_target, 'last_visited_on' => $mine->max('visited_on')?->toDateString(),
            ];
        })->sortBy([fn ($x, $y) => ($y['required'] - $y['sent']) <=> ($x['required'] - $x['sent']), fn ($x, $y) => ($x['last_visited_on'] ?? '') <=> ($y['last_visited_on'] ?? '')])->values();
    }

    /** Extra visits to one store never make up for another store that was missed. */
    private function totals(Collection $stores): array
    {
        return ['required' => $stores->sum('required'), 'done' => $stores->sum(fn ($s) => min($s['sent'], $s['required']))];
    }

    /** Supervisors with their reps. */
    public function teams(): Collection
    {
        $today = app(TeamDay::class)->for($this->reps()->pluck('id'));
        $byRep = $this->stores()->groupBy('rep.id');
        $sent = $this->sent()->selectRaw('rep_id, count(*) as n')->groupBy('rep_id')->pluck('n', 'rep_id');

        return $this->reps()->map(fn ($rep) => [
            'id' => $rep->id, 'name' => $rep->name, 'phone' => $rep->phone, 'is_active' => $rep->is_active,
            'supervisor' => $rep->manager?->only('id', 'name'),
            ...$this->totals($byRep->get($rep->id, collect())),
            'sent' => (int) ($sent[$rep->id] ?? 0), 'today' => $today[$rep->id],
        ])->filter(fn ($r) => $r['is_active'] || $r['sent'] || $r['required'])
            ->groupBy('supervisor.id')->map(fn ($rows) => [
                'supervisor' => $rows[0]['supervisor'],
                'required' => $rows->sum('required'), 'done' => $rows->sum('done'), 'sent' => $rows->sum('sent'), 'reps' => $rows->values(),
            ])->values();
    }

    private function latest(): Builder
    {
        return VisitItem::latestIn($this->visits());
    }

    /** By the latest count of each shelf: for every item, how many stores were checked, lack it, or hold stock near its end. */
    private function shelf(): Collection
    {
        return $this->shelf ??= $this->latest()->toBase()->groupBy('visit_items.product_id')
            ->selectRaw('visit_items.product_id as id, count(*) as checked, sum(case when is_available then 0 else 1 end) as missing, sum(case when is_available and date(expires_on) <= ? then 1 else 0 end) as near', [Expiring::limit()])->get();
    }

    /** Items missing from the most stores. */
    public function missing(int $limit): Collection
    {
        $rows = $this->shelf()->where('missing', '>', 0)->sortBy([['missing', 'desc'], ['id', 'asc']])->take($limit);
        $products = Product::whereIn('id', $rows->pluck('id'))->get(['id', 'code', 'name', 'packing', 'image_path'])->keyBy('id');

        return $rows->map(fn ($r) => ['product' => $products[$r->id], 'missing' => (int) $r->missing, 'checked' => (int) $r->checked])->values();
    }

    /** One line for each item missing from a store. */
    public function missingRows(): Collection
    {
        return $this->latest()->select('visit_items.*')->where('is_available', false)->with('product:id,code,name,packing', 'visit:id,store_id,rep_id,visited_on', 'visit.store:id,name,market', 'visit.rep:id,name')
            ->orderBy('product_id')->get();
    }

    public function summary(): array
    {
        $days = $this->sent()->toBase()->selectRaw('date(visited_on) as day, count(*) as n')->groupByRaw('date(visited_on)')->pluck('n', 'day');

        return [
            'month' => $this->from->format('Y-m'),
            'visits' => [...$this->totals($this->stores()), 'sent' => (int) $days->sum()],
            'shelf' => ['counted' => (int) $this->shelf()->sum('checked'), 'missing' => (int) $this->shelf()->sum('missing'), 'near' => (int) $this->shelf()->sum('near')],
            'days' => collect(range(0, $this->to->day - 1))->map(fn ($i) => ['date' => $d = $this->from->addDays($i)->toDateString(), 'sent' => (int) ($days[$d] ?? 0)]),
        ];
    }

    /** What the filters mean, in words, for the exported files. */
    public function title(): array
    {
        return array_filter([
            'الشهر' => $this->from->format('m/Y'),
            'المشرف' => isset($this->filters['supervisor_id']) ? User::visibleTo($this->viewer)->find($this->filters['supervisor_id'])?->name : null,
            'المندوب' => isset($this->filters['rep_id']) ? User::visibleTo($this->viewer)->find($this->filters['rep_id'])?->name : null,
            'الشركة' => isset($this->filters['company_id']) ? Company::find($this->filters['company_id'])?->name : null,
            'أعدّه' => $this->viewer->name,
            'التاريخ' => now()->format('Y-m-d H:i'),
        ]);
    }
}
