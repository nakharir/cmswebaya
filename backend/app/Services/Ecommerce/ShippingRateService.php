<?php

namespace App\Services\Ecommerce;

use App\Exceptions\RajaOngkirException;
use App\Models\Ecommerce\CustomerAddress;
use App\Models\Ecommerce\Product;
use App\Models\Ecommerce\ProductVariant;
use Illuminate\Validation\ValidationException;

class ShippingRateService
{
    const DEFAULT_ITEM_WEIGHT_GRAMS = 250;

    protected RajaOngkirService $rajaOngkirService;

    public function __construct(RajaOngkirService $rajaOngkirService)
    {
        $this->rajaOngkirService = $rajaOngkirService;
    }

    /**
     * Calculate total weight in grams from checkout items.
     *
     * @param array $items Array of ['product_id' => int, 'variant_id' => ?int, 'quantity' => int]
     * @return array ['total_weight' => int, 'weight_kg' => int, 'items_weight' => array]
     */
    public function calculateItemsWeight(array $items): array
    {
        $totalWeight = 0;
        $itemsWeight = [];

        // Preload products & variants
        $productIds = collect($items)->pluck('product_id')->filter()->unique()->values();
        $variantIds = collect($items)->pluck('variant_id')->filter()->unique()->values();

        $products = Product::whereIn('id', $productIds)->get()->keyBy('id');
        $variants = ProductVariant::whereIn('id', $variantIds)->get()->keyBy('id');

        foreach ($items as $index => $item) {
            $productId = $item['product_id'] ?? null;
            $variantId = $item['variant_id'] ?? null;
            $qty = (int) ($item['quantity'] ?? 1);

            $itemWeight = self::DEFAULT_ITEM_WEIGHT_GRAMS;

            if ($variantId && isset($variants[$variantId])) {
                $variant = $variants[$variantId];
                if ($variant->weight !== null && $variant->weight > 0) {
                    $itemWeight = (int) $variant->weight;
                } elseif (isset($products[$productId]) && $products[$productId]->weight > 0) {
                    $itemWeight = (int) $products[$productId]->weight;
                }
            } elseif ($productId && isset($products[$productId])) {
                $product = $products[$productId];
                if ($product->weight > 0) {
                    $itemWeight = (int) $product->weight;
                }
            }

            $lineWeight = $itemWeight * $qty;
            $totalWeight += $lineWeight;

            $itemsWeight[$index] = [
                'unit_weight' => $itemWeight,
                'quantity' => $qty,
                'total_weight' => $lineWeight,
            ];
        }

        // Billable weight in kg: minimum 1 kg, rounded up
        $weightKg = (int) max(1, ceil($totalWeight / 1000));

        return [
            'total_weight' => $totalWeight,
            'weight_kg' => $weightKg,
            'items_weight' => $itemsWeight,
        ];
    }

    /**
     * Get available shipping rates from RajaOngkir for destination and calculated weight.
     *
     * @param string $province
     * @param string|null $city
     * @param int $totalWeightGrams
     * @param string|null $postalCode
     * @param string|null $village
     * @param string|null $district
     * @param CustomerAddress|null $address
     * @param int|null $resolvedDestinationId
     * @return array
     */
    public function getAvailableRates(
        string $province,
        ?string $city = null,
        int $totalWeightGrams = 250,
        ?string $postalCode = null,
        ?string $village = null,
        ?string $district = null,
        ?CustomerAddress $address = null,
        ?int &$resolvedDestinationId = null
    ): array {
        $destinationId = $this->rajaOngkirService->resolveDestinationId(
            $postalCode,
            $village,
            $district,
            $city,
            $province,
            $address
        );

        $resolvedDestinationId = $destinationId;

        return $this->rajaOngkirService->calculateDomesticCost(
            $destinationId,
            $totalWeightGrams,
            ['jne', 'jnt']
        );
    }

    /**
     * Calculate and validate exact shipping cost for checkout via RajaOngkir.
     *
     * @param string $province
     * @param string $courier
     * @param string|null $serviceCode
     * @param int $totalWeightGrams
     * @param string|null $city
     * @param string|null $postalCode
     * @param string|null $village
     * @param string|null $district
     * @param CustomerAddress|null $address
     * @return array
     * @throws ValidationException
     */
    public function calculateExactRate(
        string $province,
        string $courier,
        ?string $serviceCode,
        int $totalWeightGrams,
        ?string $city = null,
        ?string $postalCode = null,
        ?string $village = null,
        ?string $district = null,
        ?CustomerAddress $address = null
    ): array {
        $courier = strtolower(trim($courier));
        if ($courier === 'j&t' || str_contains($courier, 'j&t') || str_contains($courier, 'jnt')) {
            $courier = 'jnt';
        } elseif (str_contains($courier, 'jne')) {
            $courier = 'jne';
        }

        if (!in_array($courier, ['jne', 'jnt'], true)) {
            throw ValidationException::withMessages([
                'shipping_courier' => ["Kurir '{$courier}' tidak didukung. Hanya JNE REG dan J&T EZ yang tersedia."],
            ]);
        }

        $expectedService = $courier === 'jne' ? 'REG' : 'EZ';
        if ($serviceCode !== null && trim($serviceCode) !== '') {
            $normalizedService = strtoupper(trim($serviceCode));
            if ($normalizedService !== $expectedService) {
                throw ValidationException::withMessages([
                    'shipping_service' => ["Layanan '{$serviceCode}' tidak didukung untuk kurir {$courier}. Gunakan layanan {$expectedService}."],
                ]);
            }
        }

        $destinationId = $this->rajaOngkirService->resolveDestinationId(
            $postalCode,
            $village,
            $district,
            $city,
            $province,
            $address
        );

        $rates = $this->rajaOngkirService->calculateDomesticCost(
            $destinationId,
            $totalWeightGrams,
            [$courier]
        );

        $selectedRate = collect($rates)->first(function ($rate) use ($courier, $expectedService) {
            return strtolower($rate['courier'] ?? '') === $courier
                && strtoupper($rate['service_code'] ?? '') === $expectedService;
        });

        if (!$selectedRate) {
            $courierLabel = $courier === 'jne' ? 'JNE' : 'J&T Express';
            throw ValidationException::withMessages([
                'shipping_courier' => ["Layanan {$courierLabel} {$expectedService} tidak tersedia untuk tujuan pengiriman ini."],
            ]);
        }

        $selectedRate['destination_id'] = $destinationId;

        return $selectedRate;
    }
}
