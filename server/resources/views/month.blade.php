<style>
  body { font-size: 10.5pt; color: #17364a; }
  h1 { font-size: 20pt; color: #1d5f88; margin: 0; }
  h2 { font-size: 13pt; color: #1d5f88; margin: 16pt 0 5pt; }
  p { margin: 2pt 0 8pt; color: #54697a; }
  table { width: 100%; border-collapse: collapse; }
  th { background-color: #1d5f88; color: #fff; padding: 5pt; text-align: right; font-size: 9.5pt; }
  td { padding: 4.5pt 5pt; border-bottom: 0.6pt solid #d5e4ee; text-align: right; }
  .sum td { background-color: #edf5fa; border: 3pt solid #fff; text-align: center; font-size: 9pt; }
  .big { font-size: 18pt; font-weight: bold; color: #1d5f88; }
  .no { color: #c22f47; font-weight: bold; }
</style>
<table><tr>
  <td style="border:0;padding:0"><h1>التقرير الشهري</h1><p>{{ config('app.brand') }}</p></td>
  <td style="border:0;padding:0;text-align:left;width:34mm"><img src="{{ resource_path('images/nawras.png') }}" style="height:20mm"></td>
  <td style="border:0;padding:0;text-align:left;width:26mm"><img src="{{ resource_path('images/hijaz.png') }}" style="height:15mm"></td>
</tr></table>
<p>{{ collect($report->title())->map(fn ($v, $k) => "$k: $v")->implode(' | ') }}</p>
@php
  $visits = $summary['visits'];
  $shelf = $summary['shelf'];
  $percent = fn ($part, $all) => $all ? round($part / $all * 100).'%' : 'لا يوجد';
  $behind = $report->stores()->filter(fn ($s) => $s['sent'] < $s['required']);
@endphp
<table class="sum"><tr>
  <td><span class="big">{{ $percent($visits['done'], $visits['required']) }}</span><br>من الزيارات المطلوبة<br>({{ $visits['done'] }} من {{ $visits['required'] }})</td>
  <td><span class="big">{{ $visits['sent'] }}</span><br>كل الزيارات المرسلة</td>
  <td><span class="big">{{ $percent($shelf['missing'], $shelf['counted']) }}</span><br>نسبة الناقص<br>({{ $shelf['missing'] }} من {{ $shelf['counted'] }})</td>
  <td><span class="big">{{ $soon->count() }}</span><br>صلاحية قريبة أو منتهية</td>
</tr></table>

<h2>المشرفون والمندوبون</h2>
<table><thead><tr><th>المشرف</th><th>المندوب</th><th>المطلوب</th><th>المنجز من المطلوب</th><th>النسبة</th><th>كل المرسل</th></tr></thead><tbody>
@forelse ($report->teams() as $team)
  @foreach ($team['reps'] as $rep)
    <tr><td>{{ $team['supervisor']['name'] ?? '' }}</td><td>{{ $rep['name'] }}</td><td>{{ $rep['required'] }}</td><td>{{ $rep['done'] }}</td><td>{{ $percent($rep['done'], $rep['required']) }}</td><td>{{ $rep['sent'] }}</td></tr>
  @endforeach
@empty
  <tr><td colspan="6">لا يوجد مندوبون.</td></tr>
@endforelse
</tbody></table>

<h2>الأصناف الأكثر نقصًا</h2>
<table><thead><tr><th>الصنف</th><th>التعبئة</th><th>ناقص في</th><th>من محلات حُصر فيها</th></tr></thead><tbody>
@forelse ($report->missing(30) as $row)
  <tr><td>{{ $row['product']->name }}</td><td>{{ $row['product']->packing }}</td><td class="no">{{ $row['missing'] }}</td><td>{{ $row['checked'] }}</td></tr>
@empty
  <tr><td colspan="4">لا توجد أصناف ناقصة.</td></tr>
@endforelse
</tbody></table>

<h2>صلاحية قريبة أو منتهية</h2>
<table><thead><tr><th>الصنف</th><th>المحل</th><th>المندوب</th><th>الكمية</th><th>تنتهي في</th><th>الأيام الباقية</th></tr></thead><tbody>
@forelse ($soon->take(100) as $row)
  <tr><td>{{ $row['product']->name }} {{ $row['product']->packing }}</td><td>{{ $row['store']->name }}</td><td>{{ $row['rep']->name }}</td>
    <td>{{ collect(['علبة' => $row['box_qty'], 'كرتون' => $row['carton_qty']])->filter()->map(fn ($n, $unit) => "$n $unit")->implode('، ') ?: 'بلا كمية' }}</td>
    <td>{{ $row['expires_on'] }}</td><td @class(['no' => $row['is_expired']])>{{ $row['is_expired'] ? 'منتهٍ' : $row['days_left'] }}</td></tr>
@empty
  <tr><td colspan="6">لا يوجد.</td></tr>
@endforelse
</tbody></table>
@if ($soon->count() > 100)<p>أقرب 100 صنف من {{ $soon->count() }}. القائمة الكاملة في ملف Excel.</p>@endif

<h2>محلات لم تكمل زياراتها</h2>
<table><thead><tr><th>المحل</th><th>الشركة</th><th>المندوب</th><th>المرسل</th><th>المطلوب</th><th>آخر زيارة</th></tr></thead><tbody>
@forelse ($behind->take(100) as $row)
  <tr><td>{{ $row['store']->name }}</td><td>{{ $row['company']->name }}</td><td>{{ $row['rep']['name'] }}</td><td>{{ $row['sent'] }}</td><td>{{ $row['required'] }}</td><td>{{ $row['last_visited_on'] ?? 'لم يُزر' }}</td></tr>
@empty
  <tr><td colspan="6">أكملت كل المحلات زياراتها.</td></tr>
@endforelse
</tbody></table>
@if ($behind->count() > 100)<p>أول 100 محل من {{ $behind->count() }}. القائمة الكاملة في ملف Excel.</p>@endif
