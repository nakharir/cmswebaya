<?php

namespace App\Notifications;

use App\Models\Ecommerce\Order;
use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Notification;

class NewOrderAdminNotification extends Notification
{
    use Queueable;

    public Order $order;

    /**
     * Create a new notification instance.
     */
    public function __construct(Order $order)
    {
        $this->order = $order;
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
            'order_id' => $this->order->id,
            'order_number' => $this->order->order_number,
            'customer_name' => $customerName,
            'total_amount' => (float) $this->order->total,
            'status' => $this->order->status,
            'payment_status' => $this->order->payment_status,
            'created_at' => $this->order->created_at?->toISOString() ?? now()->toISOString(),
            'message' => "Pesanan baru {$this->order->order_number} dari {$customerName} sebesar Rp " . number_format($this->order->total, 0, ',', '.'),
        ];
    }
}
