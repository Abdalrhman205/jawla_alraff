<?php

namespace App\Exports;

use App\Services\MonthReport;
use Illuminate\Support\Collection;
use Maatwebsite\Excel\Concerns\Export;
use Maatwebsite\Excel\Concerns\WithMultipleSheets;

class MonthWorkbook implements Export, WithMultipleSheets
{
    public function __construct(private MonthReport $report, private Collection $soon) {}

    /** @return list<Sheet> */
    public function sheets(): array
    {
        $summary = $this->report->summary();
        $title = collect($this->report->title())->map(fn ($v, $k) => [$k, $v])->values()->all();

        return [
            new Sheet('الملخص', ['البيان', 'القيمة'], [
                ...$title,
                ['الزيارات المطلوبة', $summary['visits']['required']],
                ['المنجز من المطلوب', $summary['visits']['done']],
                ['كل الزيارات المرسلة', $summary['visits']['sent']],
                ['أصناف محصورة', $summary['shelf']['counted']],
                ['منها ناقصة', $summary['shelf']['missing']],
                ['صلاحية قريبة أو منتهية', $this->soon->count()],
            ]),
            new Sheet('المندوبون', ['المشرف', 'المندوب', 'المطلوب', 'المنجز من المطلوب', 'كل المرسل'], $this->report->teams()
                ->flatMap(fn ($t) => $t['reps']->map(fn ($r) => [$t['supervisor']['name'] ?? '', $r['name'], $r['required'], $r['done'], $r['sent']]))->all()),
            new Sheet('المحلات', ['المحل', 'السوق', 'الشركة', 'المندوب', 'المشرف', 'المطلوب', 'المرسل', 'آخر زيارة'], $this->report->stores()
                ->map(fn ($s) => [$s['store']->name, $s['store']->market, $s['company']->name, $s['rep']['name'], $s['supervisor']['name'] ?? '', $s['required'], $s['sent'], $s['last_visited_on']])->all()),
            new Sheet('التقارير', ['تاريخ الزيارة', 'المحل', 'السوق', 'الشركة', 'المندوب', 'المشرف', 'الحالة', 'الأصناف', 'الناقص', 'وقت الإرسال'], $this->report->visits()
                ->with('store:id,name,market', 'company:id,name', 'rep:id,name', 'supervisor:id,name')
                ->withCount(['items', 'items as missing_count' => fn ($q) => $q->where('is_available', false)])->orderBy('visited_on')->get()
                ->map(fn ($v) => [$v->visited_on->toDateString(), $v->store->name, $v->store->market, $v->company->name, $v->rep->name, $v->supervisor->name, $v->status->label(), $v->items_count, $v->missing_count, $v->submitted_at?->format('Y-m-d H:i')])->all()),
            new Sheet('الأصناف الناقصة', ['الرمز', 'الصنف', 'التعبئة', 'المحل', 'السوق', 'المندوب', 'تاريخ الحصر', 'ملاحظة'], $this->report->missingRows()
                ->map(fn ($i) => [$i->product->code, $i->product->name, $i->product->packing, $i->visit->store->name, $i->visit->store->market, $i->visit->rep->name, $i->visit->visited_on->toDateString(), $i->note])->all()),
            new Sheet('الصلاحية', ['الرمز', 'الصنف', 'التعبئة', 'المحل', 'المندوب', 'علبة', 'كرتون', 'تنتهي في', 'الأيام الباقية'], $this->soon
                ->map(fn ($r) => [$r['product']->code, $r['product']->name, $r['product']->packing, $r['store']->name, $r['rep']->name, $r['box_qty'], $r['carton_qty'], $r['expires_on'], $r['days_left']])->all()),
        ];
    }
}
