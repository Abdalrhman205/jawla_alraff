<?php

namespace App\Http\Controllers\Api;

use App\Enums\Role;
use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\Product;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class ProductController extends Controller
{
    /** The catalogue by company and category. A rep only receives the companies assigned to them. */
    public function index(Request $request)
    {
        $user = $request->user();

        return Company::query()
            ->when($user->hasRole(Role::Rep), fn ($q) => $q->whereIn('id', $user->assignments()->active()->select('company_id')))
            ->with(['categories' => fn ($q) => $q->orderBy('sort'), 'categories.products' => fn ($q) => $q
                ->when($user->hasRole(Role::Rep), fn ($q) => $q->where('is_active', true))->orderBy('sort')])
            ->orderBy('id')->get();
    }

    public function store(Request $request)
    {
        $data = $this->validated($request);

        return DB::transaction(function () use ($data) {
            $company = Company::lockForUpdate()->findOrFail($data['company_id']);
            $last = (int) Str::afterLast($company->products()->orderByDesc('code')->value('code') ?? '0', '-');
            $data['code'] = sprintf('%s-%04d', $company->code, $last + 1);
            $data['sort'] = $last + 1;

            return Product::create($data);
        });
    }

    public function update(Request $request, Product $product)
    {
        $product->update($this->validated($request, $product));

        return $product;
    }

    public function image(Request $request, Product $product)
    {
        $request->validate(['image' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:4096']]);
        $path = $request->file('image')->store('products', 'public');
        $product->update(['image_path' => 'storage/'.$path, 'image_needs_review' => false]);

        return $product;
    }

    /** The code and the company never change, so old visits keep pointing at the right item. */
    private function validated(Request $request, ?Product $product = null): array
    {
        $companyId = $product?->company_id ?? $request->integer('company_id');

        return $request->validate([
            'company_id' => $product ? ['prohibited'] : ['required', 'exists:companies,id'],
            'category_id' => ['required', Rule::exists('categories', 'id')->where('company_id', $companyId)],
            'name' => ['required', 'string', 'max:255'],
            'packing' => ['nullable', 'string', 'max:255'],
            'is_active' => ['boolean'],
            'image_needs_review' => ['boolean'],
        ]);
    }
}
