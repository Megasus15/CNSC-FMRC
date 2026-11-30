<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

final class CustomerOrderNumbers
{
    /** Allocate inside the same transaction that creates the order. */
    public static function attributes(?int $customerId): array
    {
        if (! $customerId || ! Schema::hasTable('customer_order_counters')) {
            return [];
        }

        $number = self::numberRetainedOrders($customerId) + 1;
        self::saveCounter($customerId, $number);

        return ['customer_order_number' => $number];
    }

    public static function backfill(): void
    {
        DB::table('orders')->select('customer_id')->distinct()
            ->whereNotNull('customer_id')->whereNull('customer_order_number')
            ->chunkById(100, function ($customers): void {
                foreach ($customers as $customer) {
                    DB::transaction(function () use ($customer): void {
                        $customerId = (int) $customer->customer_id;
                        self::saveCounter($customerId, self::numberRetainedOrders($customerId));
                    }, 3);
                }
            }, 'customer_id');
    }

    private static function numberRetainedOrders(int $customerId): int
    {
        DB::table('customer_order_counters')->insertOrIgnore(['customer_id' => $customerId, 'last_number' => 0]);
        $number = (int) DB::table('customer_order_counters')->where('customer_id', $customerId)->lockForUpdate()->value('last_number');

        // A concurrent checkout and the backfill use the same lock. Include
        // hidden and archived orders when assigning their permanent numbers.
        $orders = DB::table('orders')->where('customer_id', $customerId)->whereNull('customer_order_number')
            ->orderBy('created_at')->orderBy('id')->lockForUpdate()->pluck('id');
        foreach ($orders as $id) {
            DB::table('orders')->where('id', $id)->update(['customer_order_number' => ++$number]);
        }

        return $number;
    }

    private static function saveCounter(int $customerId, int $number): void
    {
        DB::table('customer_order_counters')->where('customer_id', $customerId)->update(['last_number' => $number]);
    }
}
