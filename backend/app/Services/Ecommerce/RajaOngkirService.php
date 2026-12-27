<?php

namespace App\Services\Ecommerce;

use App\Exceptions\RajaOngkirException;
use App\Models\Ecommerce\CustomerAddress;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;

class RajaOngkirService
{
    private const ALLOWED_SERVICES = [
        'jne' => 'REG',
        'jnt' => 'EZ',
    ];

    protected function getApiKey(): string
    {
        $apiKey = trim((string) config('services.rajaongkir.api_key', ''));
        if ($apiKey === '') {
            throw new RajaOngkirException(
                'Konfigurasi API Key RajaOngkir belum diatur.',
                500,
                'RAJAONGKIR_API_KEY_MISSING'
            );
        }

        return $apiKey;
    }

    protected function getBaseUrl(): string
    {
        return rtrim(
            (string) config('services.rajaongkir.base_url', 'https://rajaongkir.komerce.id/api/v1'),
            '/'
        );
    }

    protected function getOriginId(): int
    {
        $originId = (int) config('services.rajaongkir.origin_id', 0);
        if ($originId <= 0) {
            throw new RajaOngkirException(
                'Konfigurasi lokasi asal pengiriman (RAJAONGKIR_ORIGIN_ID) belum diatur.',
                500,
                'RAJAONGKIR_ORIGIN_MISSING'
            );
        }

        return $originId;
    }

    protected function getTimeout(): int
    {
        return max(5, (int) config('services.rajaongkir.timeout', 15));
    }

    /**
     * Resolve RajaOngkir destination ID from customer address fields, with DB & cache lookup.
     */
    public function resolveDestinationId(
        ?string $postalCode,
        ?string $village,
        ?string $district,
        ?string $city,
        ?string $province,
        ?CustomerAddress $address = null
    ): int {
        if ($address && !empty($address->rajaongkir_destination_id) && (int) $address->rajaongkir_destination_id > 0) {
            return (int) $address->rajaongkir_destination_id;
        }

        $normalizedPostal = $this->normalizeText($postalCode);
        $normalizedVillage = $this->normalizeText($village);
        $normalizedDistrict = $this->normalizeText($district);
        $normalizedCity = $this->normalizeRegionName($city);
        $normalizedProvince = $this->normalizeText($province);

        $cacheKey = 'rajaongkir:dest:' . md5(implode('|', [
            $normalizedPostal,
            $normalizedVillage,
            $normalizedDistrict,
            $normalizedCity,
            $normalizedProvince,
        ]));

        $cachedId = Cache::get($cacheKey);
        if (is_numeric($cachedId) && (int) $cachedId > 0) {
            $destId = (int) $cachedId;
            $this->persistAddressDestinationId($address, $destId);
            return $destId;
        }

        $cleanPostal = $normalizedPostal !== '' ? trim((string) $postalCode) : null;
        $cleanDistrict = $this->cleanSearchRegion($district, 'district');
        $cleanCity = $this->cleanSearchRegion($city, 'city');
        $combinedDistrictCity = trim(implode(' ', array_filter([$cleanDistrict, $cleanCity]))) ?: null;

        $searchQueries = array_values(array_filter(array_unique([
            $cleanPostal,
            $combinedDistrictCity,
            $cleanDistrict,
            $cleanCity,
        ])));

        if (empty($searchQueries)) {
            throw new RajaOngkirException(
                'Data wilayah atau kode pos tujuan pengiriman tidak lengkap.',
                422,
                'DESTINATION_INCOMPLETE'
            );
        }

        $bestCandidate = null;
        $bestScore = -1;

        foreach ($searchQueries as $query) {
            $candidates = $this->searchDomesticDestinations($query, 25);
            if (empty($candidates)) {
                continue;
            }

            foreach ($candidates as $candidate) {
                $score = $this->scoreDestinationCandidate(
                    $candidate,
                    $normalizedPostal,
                    $normalizedVillage,
                    $normalizedDistrict,
                    $normalizedCity,
                    $normalizedProvince
                );

                if ($score > $bestScore) {
                    $bestScore = $score;
                    $bestCandidate = $candidate;
                }
            }

            // Stop early when we have a strong postal/region match
            if ($bestCandidate && $bestScore >= 50) {
                break;
            }
        }

        if (!$bestCandidate || empty($bestCandidate['id'])) {
            throw new RajaOngkirException(
                'Lokasi tujuan pengiriman tidak ditemukan di sistem RajaOngkir. Pastikan kode pos dan data wilayah alamat sudah benar.',
                422,
                'DESTINATION_NOT_FOUND'
            );
        }

        $destinationId = (int) $bestCandidate['id'];
        $ttlMinutes = max(60, (int) config('services.rajaongkir.destination_cache_ttl', 43200));
        Cache::put($cacheKey, $destinationId, now()->addMinutes($ttlMinutes));

        $this->persistAddressDestinationId($address, $destinationId);

        return $destinationId;
    }

    /**
     * Search domestic destinations via RajaOngkir API V2.
     *
     * @return array<int, array<string, mixed>>
     */
    public function searchDomesticDestinations(string $search, int $limit = 20): array
    {
        $apiKey = $this->getApiKey();
        $url = $this->getBaseUrl() . '/destination/domestic-destination';

        try {
            $response = Http::withHeaders([
                'key' => $apiKey,
                'Accept' => 'application/json',
            ])
                ->timeout($this->getTimeout())
                ->get($url, [
                    'search' => $search,
                    'limit' => $limit,
                    'offset' => 0,
                ]);
        } catch (ConnectionException $e) {
            Log::error('RajaOngkir destination search connection failed', [
                'search' => $search,
                'error' => $e->getMessage(),
            ]);
            throw new RajaOngkirException(
                'Gagal terhubung ke layanan pencarian lokasi RajaOngkir. Silakan coba beberapa saat lagi.',
                503,
                'RAJAONGKIR_CONNECTION_FAILED',
                $e
            );
        } catch (\Throwable $e) {
            Log::error('RajaOngkir destination search unexpected error', [
                'search' => $search,
                'error' => $e->getMessage(),
            ]);
            throw new RajaOngkirException(
                'Terjadi kesalahan saat mencari lokasi pengiriman RajaOngkir.',
                502,
                'RAJAONGKIR_ERROR',
                $e
            );
        }

        $payload = $response->json();

        // RajaOngkir Komerce returns HTTP 404 when a search keyword has no matches;
        // treat that specific "not found" response as empty candidates so fallback queries can run.
        if ($this->isDestinationNotFoundResponse($response, $payload)) {
            return [];
        }

        $this->guardApiResponse($response, 'destination search');

        $data = $payload['data'] ?? null;

        return is_array($data) ? $data : [];
    }

    /**
     * Calculate shipping cost from RajaOngkir and strictly filter to JNE REG & J&T EZ.
     *
     * @param int $destinationId
     * @param int $weightGrams
     * @param array<int, string> $couriers
     * @return array<int, array<string, mixed>>
     */
    public function calculateDomesticCost(
        int $destinationId,
        int $weightGrams,
        array $couriers = ['jne', 'jnt']
    ): array {
        $originId = $this->getOriginId();

        if ($destinationId <= 0) {
            throw new RajaOngkirException(
                'Destination ID pengiriman tidak valid.',
                422,
                'INVALID_DESTINATION'
            );
        }

        if ($weightGrams <= 0) {
            throw new RajaOngkirException(
                'Berat total pengiriman harus lebih dari 0 gram.',
                422,
                'INVALID_WEIGHT'
            );
        }

        $normalizedCouriers = array_values(array_filter(array_unique(array_map(
            fn ($c) => $this->normalizeCourierCode((string) $c),
            $couriers
        ))));

        if (empty($normalizedCouriers)) {
            $normalizedCouriers = ['jne', 'jnt'];
        }

        $apiKey = $this->getApiKey();
        $url = $this->getBaseUrl() . '/calculate/domestic-cost';

        try {
            $response = Http::withHeaders([
                'key' => $apiKey,
                'Accept' => 'application/json',
            ])
                ->asForm()
                ->timeout($this->getTimeout())
                ->post($url, [
                    'origin' => $originId,
                    'destination' => $destinationId,
                    'weight' => $weightGrams,
                    'courier' => implode(':', $normalizedCouriers),
                ]);
        } catch (ConnectionException $e) {
            Log::error('RajaOngkir cost calculation connection failed', [
                'origin' => $originId,
                'destination' => $destinationId,
                'weight' => $weightGrams,
                'error' => $e->getMessage(),
            ]);
            throw new RajaOngkirException(
                'Gagal terhubung ke layanan ongkos kirim RajaOngkir. Silakan coba beberapa saat lagi.',
                503,
                'RAJAONGKIR_CONNECTION_FAILED',
                $e
            );
        } catch (\Throwable $e) {
            Log::error('RajaOngkir cost calculation unexpected error', [
                'origin' => $originId,
                'destination' => $destinationId,
                'weight' => $weightGrams,
                'error' => $e->getMessage(),
            ]);
            throw new RajaOngkirException(
                'Terjadi kesalahan saat menghitung ongkos kirim melalui RajaOngkir.',
                502,
                'RAJAONGKIR_ERROR',
                $e
            );
        }

        $this->guardApiResponse($response, 'calculate domestic cost');

        $payload = $response->json();
        if (!is_array($payload) || !array_key_exists('data', $payload) || !is_array($payload['data'])) {
            Log::error('RajaOngkir invalid response structure', [
                'body' => $response->body(),
            ]);
            throw new RajaOngkirException(
                'Respons layanan ongkos kirim RajaOngkir tidak sesuai.',
                502,
                'RAJAONGKIR_INVALID_RESPONSE'
            );
        }

        $weightKg = (int) max(1, ceil($weightGrams / 1000));
        $filtered = [];

        foreach ($payload['data'] as $item) {
            if (!is_array($item)) {
                continue;
            }

            $courierCode = $this->normalizeCourierCode((string) ($item['code'] ?? ''));
            $serviceCode = strtoupper(trim((string) ($item['service'] ?? '')));

            if (!isset(self::ALLOWED_SERVICES[$courierCode])) {
                continue;
            }

            if ($serviceCode !== self::ALLOWED_SERVICES[$courierCode]) {
                continue;
            }

            $cost = $item['cost'] ?? null;
            if (!is_numeric($cost) || (float) $cost <= 0) {
                continue;
            }

            $courierName = $courierCode === 'jne' ? 'JNE Express' : 'J&T Express';
            $displayServiceName = $courierCode === 'jne' ? 'REG (Regular)' : 'EZ (Reguler)';
            $methodName = "{$courierName} — {$displayServiceName}";
            $etd = $this->formatEtd($item['etd'] ?? null);

            $filtered[$courierCode] = [
                'courier' => $courierCode,
                'courier_name' => $courierName,
                'service_code' => $serviceCode,
                'service_name' => $displayServiceName,
                'shipping_method' => $methodName,
                'cost' => (float) $cost,
                'etd' => $etd,
                'total_weight' => $weightGrams,
                'weight_kg' => $weightKg,
            ];
        }

        $options = array_values($filtered);

        // Sort: 1. JNE Express — REG (Regular), 2. J&T Express — EZ (Reguler)
        usort($options, function ($a, $b) {
            $sortOrder = ['jne' => 1, 'jnt' => 2];
            return ($sortOrder[$a['courier']] ?? 99) <=> ($sortOrder[$b['courier']] ?? 99);
        });

        return $options;
    }

    /**
     * Validate HTTP status and RajaOngkir meta status.
     *
     * @param \Illuminate\Http\Client\Response $response
     * @param string $context
     */
    protected function guardApiResponse($response, string $context): void
    {
        $status = $response->status();
        $json = $response->json();
        $metaMessage = is_array($json) ? (string) ($json['meta']['message'] ?? '') : '';

        if ($status === 401 || $status === 403 || str_contains(strtolower($metaMessage), 'invalid api key')) {
            Log::error("RajaOngkir invalid API key during {$context}", [
                'status' => $status,
                'message' => $metaMessage,
            ]);
            throw new RajaOngkirException(
                'Konfigurasi API Key RajaOngkir tidak valid. Silakan hubungi admin.',
                502,
                'RAJAONGKIR_INVALID_API_KEY'
            );
        }

        if (!$response->successful()) {
            Log::error("RajaOngkir HTTP error during {$context}", [
                'status' => $status,
                'body' => $response->body(),
            ]);
            throw new RajaOngkirException(
                'Layanan ongkos kirim RajaOngkir sedang bermasalah. Silakan coba beberapa saat lagi.',
                502,
                'RAJAONGKIR_API_ERROR'
            );
        }

        if (is_array($json) && isset($json['meta']['code']) && (int) $json['meta']['code'] >= 400) {
            Log::error("RajaOngkir meta error during {$context}", [
                'meta' => $json['meta'],
            ]);
            throw new RajaOngkirException(
                $metaMessage !== '' ? $metaMessage : 'Gagal memproses permintaan ke RajaOngkir.',
                502,
                'RAJAONGKIR_META_ERROR'
            );
        }
    }

    protected function persistAddressDestinationId(?CustomerAddress $address, int $destinationId): void
    {
        if (!$address || $destinationId <= 0) {
            return;
        }

        try {
            if (Schema::hasColumn('ecommerce_customer_addresses', 'rajaongkir_destination_id')) {
                if ((int) $address->rajaongkir_destination_id !== $destinationId) {
                    $address->rajaongkir_destination_id = $destinationId;
                    $address->save();
                }
            }
        } catch (\Throwable $e) {
            Log::warning('Failed to persist rajaongkir_destination_id on address', [
                'address_id' => $address->id,
                'error' => $e->getMessage(),
            ]);
        }
    }

    protected function scoreDestinationCandidate(
        array $candidate,
        string $postal,
        string $village,
        string $district,
        string $city,
        string $province
    ): int {
        $score = 0;

        $candPostal = $this->normalizeText($candidate['zip_code'] ?? '');
        $candVillage = $this->normalizeText($candidate['subdistrict_name'] ?? '');
        $candDistrict = $this->normalizeText($candidate['district_name'] ?? '');
        $candCity = $this->normalizeRegionName($candidate['city_name'] ?? '');
        $candProvince = $this->normalizeText($candidate['province_name'] ?? '');

        if ($postal !== '' && $candPostal === $postal) {
            $score += 50;
        }

        if ($village !== '' && $candVillage !== '') {
            if ($candVillage === $village) {
                $score += 30;
            } elseif (str_contains($candVillage, $village) || str_contains($village, $candVillage)) {
                $score += 18;
            }
        }

        if ($district !== '' && $candDistrict !== '') {
            if ($candDistrict === $district) {
                $score += 20;
            } elseif (str_contains($candDistrict, $district) || str_contains($district, $candDistrict)) {
                $score += 12;
            }
        }

        if ($city !== '' && $candCity !== '') {
            if ($candCity === $city) {
                $score += 15;
            } elseif (str_contains($candCity, $city) || str_contains($city, $candCity)) {
                $score += 8;
            }
        }

        if ($province !== '' && $candProvince !== '') {
            if ($candProvince === $province) {
                $score += 10;
            } elseif (str_contains($candProvince, $province) || str_contains($province, $candProvince)) {
                $score += 5;
            }
        }

        return $score;
    }

    protected function normalizeCourierCode(string $courier): string
    {
        $c = strtolower(trim($courier));
        if ($c === 'j&t' || str_contains($c, 'j&t') || str_contains($c, 'jnt')) {
            return 'jnt';
        }
        if (str_contains($c, 'jne')) {
            return 'jne';
        }
        return $c;
    }

    protected function normalizeText(?string $value): string
    {
        if ($value === null) {
            return '';
        }
        $clean = strtolower(trim($value));
        $clean = preg_replace('/\s*\(.*?\)\s*/', ' ', $clean);
        $clean = preg_replace('/\s+/', ' ', $clean);
        return trim((string) $clean);
    }

    protected function isDestinationNotFoundResponse($response, $payload): bool
    {
        if ($response->status() !== 404 || !is_array($payload) || !isset($payload['meta'])) {
            return false;
        }

        $metaMessage = strtolower(trim((string) ($payload['meta']['message'] ?? '')));

        return str_contains($metaMessage, 'not found');
    }

    protected function cleanSearchRegion(?string $value, string $type): ?string
    {
        if ($value === null) {
            return null;
        }

        $clean = trim(preg_replace('/\s+/', ' ', $value) ?? '');
        if ($clean === '') {
            return null;
        }

        if ($type === 'district') {
            $clean = preg_replace('/^(kec\.?|kecamatan)\s+/i', '', $clean);
        } elseif ($type === 'city') {
            $clean = preg_replace('/^(kota|kabupaten|kab\.?)\s+/i', '', $clean);
        }

        $clean = trim((string) $clean);

        return $clean !== '' ? $clean : null;
    }

    protected function normalizeRegionName(?string $value): string
    {
        $clean = $this->normalizeText($value);
        $clean = preg_replace('/^(kota|kabupaten|kab\.?)\s+/', '', $clean);
        return trim((string) $clean);
    }

    protected function formatEtd(?string $etd): ?string
    {
        if ($etd === null) {
            return null;
        }
        $clean = trim($etd);
        if ($clean === '' || strtolower($clean) === 'null') {
            return null;
        }
        if (preg_match('/hari/i', $clean)) {
            return $clean;
        }
        return "{$clean} hari";
    }
}
