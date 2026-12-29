<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Visit;
use App\Models\VisitPhoto;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;

class VisitPhotoController extends Controller
{
    public function store(Request $request, string $visit)
    {
        $visit = Visit::where('rep_id', $request->user()->id)->findOrFail($visit);
        $data = $request->validate([
            'id' => ['required', 'uuid'],
            'product_id' => ['nullable', Rule::exists('products', 'id')->where('company_id', $visit->company_id)],
            'photo' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
        ]);

        // The same photo sent twice is stored once.
        if ($existing = VisitPhoto::find($data['id'])) {
            abort_unless($existing->visit_id === $visit->id, 409);

            return $existing;
        }

        $path = $request->file('photo')->store('visits/'.$visit->id, 'local');

        try {
            return DB::transaction(function () use ($visit, $data, $path) {
                $locked = Visit::lockForUpdate()->findOrFail($visit->id);
                abort_unless($locked->status->editableByRep(), 409, 'أُرسل هذا التقرير ولا يمكن تعديله.');
                abort_if($locked->photos()->count() >= 300, 422, 'بلغت الزيارة الحد الأعلى من الصور.');

                return $locked->photos()->create(['id' => $data['id'], 'product_id' => $data['product_id'] ?? null, 'path' => $path]);
            });
        } catch (\Throwable $e) {
            Storage::disk('local')->delete($path);
            throw $e;
        }
    }

    public function show(Request $request, VisitPhoto $photo)
    {
        abort_unless(Visit::visibleTo($request->user())->whereKey($photo->visit_id)->exists(), 404);

        return Storage::disk('local')->response($photo->path, null, ['Cache-Control' => 'private, max-age=86400', 'X-Content-Type-Options' => 'nosniff']);
    }

    public function destroy(Request $request, VisitPhoto $photo)
    {
        $visit = Visit::where('rep_id', $request->user()->id)->findOrFail($photo->visit_id);
        abort_unless($visit->status->editableByRep(), 409, 'أُرسل هذا التقرير ولا يمكن تعديله.');
        $photo->delete();
        Storage::disk('local')->delete($photo->path);

        return response()->noContent();
    }
}
