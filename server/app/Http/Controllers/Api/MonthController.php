<?php

namespace App\Http\Controllers\Api;

use App\Enums\Role;
use App\Enums\VisitStatus;
use App\Exports\MonthWorkbook;
use App\Http\Controllers\Controller;
use App\Models\Visit;
use App\Services\Expiring;
use App\Services\MonthReport;
use Illuminate\Http\Request;
use Maatwebsite\Excel\Facades\Excel;
use Mpdf\Mpdf;

class MonthController extends Controller
{
    /** The manager's and the general manager's first screen. */
    public function show(Request $request, Expiring $expiring)
    {
        $report = $this->report($request);
        $user = $request->user();
        $soon = $expiring->query($user, $report->filters);

        return $report->summary() + [
            'waiting' => Visit::visibleTo($user)->where('status', $user->hasRole(Role::Manager) ? VisitStatus::Approved : VisitStatus::Raised)->count(),
            'teams' => $report->teams(),
            'missing' => $report->missing(10),
            'behind' => $report->stores()->filter(fn ($s) => $s['sent'] < $s['required'])->take(10)->values(),
            'behind_count' => $report->stores()->filter(fn ($s) => $s['sent'] < $s['required'])->count(),
            'expiring' => (clone $soon)->count(),
            'expired' => $soon->where('expires_on', '<', today()->toDateString())->count(),
        ];
    }

    public function export(Request $request, Expiring $expiring, string $format)
    {
        // A month of a large team fills more than the usual 128 MB while the workbook is written.
        ini_set('memory_limit', '512M');
        $report = $this->report($request);
        $soon = $expiring->rows($request->user(), $report->filters);
        $name = 'jawla-'.$report->from->format('Y-m').'.'.$format;

        if ($format === 'xlsx') {
            return Excel::download(new MonthWorkbook($report, $soon), $name);
        }

        $temp = storage_path('framework/cache/mpdf');
        $pdf = new Mpdf(['tempDir' => $temp, 'default_font' => 'xbriyaz', 'format' => 'A4', 'margin_top' => 12, 'margin_bottom' => 16, 'margin_left' => 12, 'margin_right' => 12]);
        $pdf->SetDirectionality('rtl');
        $pdf->SetTitle(config('app.brand').' '.$report->from->format('m/Y'));
        $pdf->SetHTMLFooter('<div style="text-align:center;font-size:9pt;color:#54697a">صفحة {PAGENO} من {nbpg}</div>');
        $pdf->WriteHTML(view('month', ['report' => $report, 'summary' => $report->summary(), 'soon' => $soon])->render());

        return response($pdf->Output('', 'S'), 200, ['Content-Type' => 'application/pdf', 'Content-Disposition' => 'attachment; filename="'.$name.'"']);
    }

    private function report(Request $request): MonthReport
    {
        return new MonthReport($request->user(), $request->validate([
            'month' => ['nullable', 'date_format:Y-m'],
            'supervisor_id' => ['nullable', 'integer'],
            'rep_id' => ['nullable', 'integer'],
            'company_id' => ['nullable', 'integer'],
        ]));
    }
}
