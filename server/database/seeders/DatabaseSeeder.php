<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->call(CatalogSeeder::class);

        // Demo accounts share a known password, so they never reach the live server.
        if (app()->environment('local')) {
            $this->call(DemoSeeder::class);
        }
    }
}
