<?php

namespace App\Notifications;

use App\Models\Ecommerce\Order;
use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Notification;

class OrderCancelledAdminNotification extends Notification
{
    use Queueable;

    public Order $order;
    public string $reason;
    public ?string $notes;

    /**
     * Create a new notification instance.
     */
    public function __construct(Order $order, string $reason, ?string $notes = null)
    {
        $this->order = $order;
        $this->reason = $reason;
        $this->notes = $notes;
    }

    /**
     * Get the notification's delivery channels.
     *
     * @return array<int, string>
     */
    public function via(object $notifiable): array
    {
        return ['database'];
    }

    /**
     * Get the array representation of the notification for database storage.
     *
     * @return array<string, mixed>
     */
    public function toArray(object $notifiable): array
    {
        $customerName = $this->order->customer?->name 
            ?: $this->order->shipping_name 
            ?: 'Pelanggan';

        return [
            'notification_type' => 'order_cancelled',
            'order_id' => $this->order->id,
            'order_number' => $this->order->order_number,
            'customer_name' => $customerName,
            'total_amount' => (float) $this->order->total,
            'status' => 'cancelled',
            'payment_status' => $this->order->payment_status,
            'cancellation_reason' => $this->reason,
            'cancellation_notes' => $this->notes,
            'cancelled_by' => 'customer',
            'created_at' => now()->toISOString(),
            'message' => "Pesanan {$this->order->order_number} telah dibatalkan oleh pelanggan {$customerName}. Alasan: {$this->reason}",
        ];
    }
}
