<?php

namespace Database\Seeders;

use App\Models\Category;
use App\Models\Company;
use App\Models\Product;
use Illuminate\Database\Seeder;

/** Adds the 159 items with fixed codes. Running it again never overwrites edits made in the app. */
class CatalogSeeder extends Seeder
{
    public function run(): void
    {
        $companies = json_decode(file_get_contents(database_path('data/catalog.json')), true, flags: JSON_THROW_ON_ERROR);

        foreach ($companies as $c) {
            $company = Company::firstOrCreate(['code' => $c['code']], ['name' => $c['name']]);

            foreach ($c['categories'] as $i => $cat) {
                $category = Category::firstOrCreate(['company_id' => $company->id, 'name' => $cat['name']], ['sort' => $i + 1]);

                foreach ($cat['products'] as $p) {
                    Product::firstOrCreate(['code' => $p['code']], [
                        'company_id' => $company->id,
                        'category_id' => $category->id,
                        'name' => $p['name'],
                        'packing' => $p['packing'],
                        'image_path' => $p['image'] ? 'images/products/'.$p['image'] : null,
                        'image_needs_review' => $p['image_needs_review'],
                        'sort' => (int) substr($p['code'], 3),
                    ]);
                }
            }
        }
    }
}
