<?php

namespace App\Http\Resources\Ecommerce;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class OrderResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        if ($this->relationLoaded('items') && $this->items->isNotEmpty()) {
            $totalWeight = 0;
            $hasMissingWeight = false;

            foreach ($this->items as $item) {
                $itemWeight = ($item->weight !== null && (int) $item->weight > 0)
                    ? (int) $item->weight
                    : null;

                if ($itemWeight === null) {
                    $hasMissingWeight = true;
                } else {
                    $totalWeight += ($itemWeight * max(1, (int) $item->quantity));
                }
            }
        } else {
            $totalWeight = (int) ($this->total_weight ?? 0);
            $hasMissingWeight = $totalWeight <= 0;
        }

        $totalWeightKg = $totalWeight > 0 ? max(1, (int) ceil($totalWeight / 1000)) : 0;

        $paymentMethod = $this->payment_method ?? 'manual_transfer';
        $paymentMethodKey = strtoupper((string) $paymentMethod);
        $configuredMethod = config("ecommerce.payment_methods.{$paymentMethodKey}");

        $bankName = is_array($configuredMethod)
            ? ($configuredMethod['bank_name'] ?? $paymentMethodKey)
            : config('ecommerce.manual_transfer.bank_name', 'BCA');
        $accountNumber = is_array($configuredMethod)
            ? ($configuredMethod['account_number'] ?? '')
            : config('ecommerce.manual_transfer.account_number', 'Belum dikonfigurasi');
        $accountHolder = is_array($configuredMethod)
            ? ($configuredMethod['account_holder'] ?? 'EMY EKO DAMAYANTI')
            : config('ecommerce.manual_transfer.account_holder', 'EMY EKO DAMAYANTI');

        return [
            'id' => $this->id,
            'customer_id' => $this->customer_id,
            'customer' => $this->customer ? [
                'id' => $this->customer->id,
                'name' => $this->customer->name,
                'email' => $this->customer->email,
                'phone' => $this->customer->phone ?? $this->shipping_whatsapp,
            ] : null,
            'order_number' => $this->order_number,
            'status' => $this->status,
            'payment_status' => $this->payment_status ?? 'unpaid',
            'payment_method' => $paymentMethod,
            'payment_details' => [
                'bank_name' => $bankName,
                'account_number' => $accountNumber,
                'account_holder' => $accountHolder,
                'expires_at' => $this->created_at ? $this->created_at->copy()->addHours((int) config('ecommerce.manual_transfer.payment_deadline_hours', 24))->toIso8601String() : null,
            ],
            'transfer_proof_url' => $this->transfer_proof
                ? \Illuminate\Support\Facades\Storage::disk('public')->url($this->transfer_proof)
                : null,
            'shipping_method' => $this->shipping_method,
            'shipping_courier' => $this->shipping_courier ?? $this->shipping_method,
            'shipping_courier_code' => $this->shipping_courier_code,
            'shipping_service' => $this->shipping_service,
            'shipping_service_code' => $this->shipping_service_code,
            'shipping_etd' => $this->shipping_etd,
            'shipping_destination_id' => $this->shipping_destination_id,
            'total_weight' => $totalWeight,
            'total_weight_kg' => $totalWeightKg,
            'is_weight_complete' => !$hasMissingWeight,
            'shipping_name' => $this->shipping_name,
            'shipping_whatsapp' => $this->shipping_whatsapp,
            'shipping_address' => $this->shipping_address,
            'shipping_kecamatan' => $this->shipping_kecamatan,
            'shipping_city' => $this->shipping_city,
            'shipping_province' => $this->shipping_province,
            'shipping_postal_code' => $this->shipping_postal_code,
            'shipping_address_snapshot' => [
                'recipient_name' => $this->shipping_name,
                'whatsapp' => $this->shipping_whatsapp,
                'address' => $this->shipping_address,
                'district' => $this->shipping_kecamatan,
                'city' => $this->shipping_city,
                'province' => $this->shipping_province,
                'postal_code' => $this->shipping_postal_code,
            ],
            'tracking_number' => $this->tracking_number,
            'notes' => $this->notes,
            'subtotal' => (float) $this->subtotal,
            'shipping_cost' => (float) $this->shipping_cost,
            'total' => (float) $this->total,
            'cancelled_at' => $this->cancelled_at ? $this->cancelled_at->toIso8601String() : null,
            'cancelled_by' => $this->cancelled_by,
            'cancelled_by_id' => $this->cancelled_by_id,
            'cancelled_by_name' => $this->cancelledByUser ? $this->cancelledByUser->name : null,
            'cancellation_reason' => $this->cancellation_reason,
            'cancellation_notes' => $this->cancellation_notes,
            'requires_refund' => (bool) ($this->requires_refund ?? false),
            'refund_status' => $this->refund_status ?? 'none',
            'status_histories' => $this->relationLoaded('statusHistories')
                ? $this->statusHistories->map(fn($h) => [
                    'id' => $h->id,
                    'status' => $h->status,
                    'previous_status' => $h->previous_status,
                    'changed_by_type' => $h->changed_by_type,
                    'changed_by_id' => $h->changed_by_id,
                    'reason' => $h->reason,
                    'notes' => $h->notes,
                    'created_at' => $h->created_at?->toIso8601String(),
                ])
                : [],
            'items' => OrderItemResource::collection($this->whenLoaded('items')),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
