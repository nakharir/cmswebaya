<?php

namespace App\Http\Requests\Ecommerce;

use Illuminate\Foundation\Http\FormRequest;

class CreateOrderRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, \Illuminate\Contracts\Validation\ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'address_id' => ['nullable', 'integer'],
            'shipping_name' => ['required_without:address_id', 'nullable', 'string', 'max:255'],
            'shipping_whatsapp' => ['required_without:address_id', 'nullable', 'string', 'max:50'],
            'shipping_address' => ['required_without:address_id', 'nullable', 'string', 'max:1000'],
            'shipping_village' => ['nullable', 'string', 'max:255'],
            'shipping_kecamatan' => ['required_without:address_id', 'nullable', 'string', 'max:255'],
            'shipping_city' => ['required_without:address_id', 'nullable', 'string', 'max:255'],
            'shipping_province' => ['required_without:address_id', 'nullable', 'string', 'max:255'],
            'shipping_postal_code' => ['required_without:address_id', 'nullable', 'string', 'max:20'],
            'shipping_method' => ['nullable', 'string', 'max:100'],
            'shipping_courier' => ['nullable', 'string', 'max:50'],
            'shipping_service' => ['nullable', 'string', 'max:50'],
            'expected_shipping_cost' => ['nullable', 'numeric', 'min:0'],
            'payment_method' => ['nullable', 'string', 'max:50', 'in:BRI,SEABANK,BCA,bri,seabank,bca,manual_transfer'],
            'notes' => ['nullable', 'string', 'max:500'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.product_id' => ['required', 'integer'],
            'items.*.variant_id' => ['nullable', 'integer'],
            'items.*.quantity' => ['required', 'integer', 'min:1'],
        ];
    }

    /**
     * Configure validator instance to ensure at least shipping_method or shipping_courier is provided.
     */
    public function withValidator($validator)
    {
        $validator->after(function ($validator) {
            $hasMethod = !empty($this->input('shipping_method'));
            $hasCourier = !empty($this->input('shipping_courier'));

            if (!$hasMethod && !$hasCourier) {
                $validator->errors()->add('shipping_courier', 'Kurir / metode pengiriman wajib dipilih.');
            }
        });
    }

    /**
     * Get custom messages for validator errors.
     *
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'address_id.integer' => 'ID alamat harus berupa integer.',
            'shipping_name.required_without' => 'Nama penerima wajib diisi.',
            'shipping_whatsapp.required_without' => 'Nomor WhatsApp wajib diisi.',
            'shipping_address.required_without' => 'Alamat lengkap wajib diisi.',
            'shipping_kecamatan.required_without' => 'Kecamatan wajib diisi.',
            'shipping_city.required_without' => 'Kota atau kabupaten wajib diisi.',
            'shipping_province.required_without' => 'Provinsi wajib diisi.',
            'shipping_postal_code.required_without' => 'Kode pos wajib diisi.',
            'items.required' => 'Item pesanan tidak boleh kosong.',
            'items.array' => 'Item pesanan harus berupa array.',
            'items.min' => 'Item pesanan minimal harus memiliki 1 item.',
            'items.*.product_id.required' => 'ID produk wajib diisi.',
            'items.*.product_id.integer' => 'ID produk harus berupa integer.',
            'items.*.variant_id.integer' => 'ID varian harus berupa integer.',
            'items.*.quantity.required' => 'Jumlah kuantitas wajib diisi.',
            'items.*.quantity.integer' => 'Jumlah kuantitas harus berupa integer.',
            'items.*.quantity.min' => 'Jumlah kuantitas minimal 1.',
        ];
    }
}
