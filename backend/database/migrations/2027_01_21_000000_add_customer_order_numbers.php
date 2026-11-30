<?php

use App\Services\CustomerOrderNumbers;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private const INDEX = 'orders_customer_order_number_unique';

    public function up(): void
    {
        if (! Schema::hasColumn('orders', 'customer_order_number')) {
            Schema::table('orders', fn (Blueprint $table) => $table->unsignedBigInteger('customer_order_number')->nullable());
        }
        if (! Schema::hasIndex('orders', self::INDEX)) {
            Schema::table('orders', fn (Blueprint $table) => $table->unique(['customer_id', 'customer_order_number'], self::INDEX));
        }
        if (! Schema::hasTable('customer_order_counters')) {
            Schema::create('customer_order_counters', function (Blueprint $table): void {
                $table->foreignId('customer_id')->primary()->constrained('users')->cascadeOnDelete();
                $table->unsignedBigInteger('last_number');
            });
        }

        CustomerOrderNumbers::backfill();
    }

    public function down(): void
    {
        Schema::dropIfExists('customer_order_counters');
        Schema::table('orders', function (Blueprint $table): void {
            $table->dropUnique(self::INDEX);
            $table->dropColumn('customer_order_number');
        });
    }
};
