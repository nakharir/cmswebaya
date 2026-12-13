<?php

namespace App\Services\Ecommerce;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

class ReviewMediaService
{
    public const MAX_FILES_PER_REVIEW = 5;
    public const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
    public const MAX_VIDEO_SIZE_BYTES = 30 * 1024 * 1024; // 30 MB
    public const MAX_VIDEO_DURATION_SECONDS = 60;

    public const ALLOWED_IMAGE_MIMES = [
        'image/jpeg',
        'image/png',
        'image/webp',
    ];

    public const ALLOWED_VIDEO_MIMES = [
        'video/mp4',
        'video/webm',
    ];

    /**
     * Validate an array of uploaded media files (images and/or videos).
     *
     * @param UploadedFile[] $files
     * @return array<int, array{file: UploadedFile, media_type: string, mime_type: string, file_size: int}>
     * @throws ValidationException
     */
    public function validateFiles(array $files): array
    {
        if (count($files) > self::MAX_FILES_PER_REVIEW) {
            throw ValidationException::withMessages([
                'media' => ['Maksimal ' . self::MAX_FILES_PER_REVIEW . ' file gabungan foto dan video per ulasan.'],
            ]);
        }

        $validated = [];

        foreach ($files as $index => $file) {
            if (!$file instanceof UploadedFile || !$file->isValid()) {
                throw ValidationException::withMessages([
                    "media.{$index}" => ['File media gagal diunggah atau tidak valid.'],
                ]);
            }

            $realPath = $file->getRealPath();
            if (!$realPath || !is_readable($realPath)) {
                throw ValidationException::withMessages([
                    "media.{$index}" => ['File media tidak dapat dibaca.'],
                ]);
            }

            $mime = $this->detectMimeType($realPath, $file->getMimeType());
            $size = (int) $file->getSize();

            if (in_array($mime, self::ALLOWED_IMAGE_MIMES, true)) {
                $this->validateImage($realPath, $mime, $size, $index);
                $validated[] = [
                    'file' => $file,
                    'media_type' => 'image',
                    'mime_type' => $mime,
                    'file_size' => $size,
                ];
            } elseif (in_array($mime, self::ALLOWED_VIDEO_MIMES, true)) {
                $this->validateVideo($realPath, $mime, $size, $index);
                $validated[] = [
                    'file' => $file,
                    'media_type' => 'video',
                    'mime_type' => $mime,
                    'file_size' => $size,
                ];
            } else {
                throw ValidationException::withMessages([
                    "media.{$index}" => ['Format file tidak didukung. Gunakan foto (JPG, JPEG, PNG, WebP) atau video (MP4, WebM).'],
                ]);
            }
        }

        return $validated;
    }

    /**
     * Store validated media files to public disk.
     * Returns metadata ready for ProductReviewMedia creation.
     *
     * @param array<int, array{file: UploadedFile, media_type: string, mime_type: string, file_size: int}> $validatedFiles
     * @return array<int, array{media_type: string, file_path: string, mime_type: string, file_size: int}>
     */
    public function storeFiles(array $validatedFiles): array
    {
        $stored = [];

        try {
            foreach ($validatedFiles as $item) {
                $path = $item['file']->store('ecommerce/reviews', 'public');
                if (!$path) {
                    throw new \RuntimeException('Gagal menyimpan file media ulasan.');
                }

                $stored[] = [
                    'media_type' => $item['media_type'],
                    'file_path' => $path,
                    'mime_type' => $item['mime_type'],
                    'file_size' => $item['file_size'],
                ];
            }
        } catch (\Throwable $e) {
            $this->cleanupPaths(array_column($stored, 'file_path'));
            throw $e;
        }

        return $stored;
    }

    /**
     * Delete stored files on rollback or failure.
     *
     * @param string[] $paths
     */
    public function cleanupPaths(array $paths): void
    {
        foreach ($paths as $path) {
            if ($path && Storage::disk('public')->exists($path)) {
                Storage::disk('public')->delete($path);
            }
        }
    }

    protected function detectMimeType(string $realPath, ?string $fallbackMime): string
    {
        if (function_exists('finfo_open')) {
            $finfo = finfo_open(FILEINFO_MIME_TYPE);
            if ($finfo !== false) {
                $detected = finfo_file($finfo, $realPath);
                finfo_close($finfo);
                if (is_string($detected) && $detected !== '') {
                    return strtolower($detected);
                }
            }
        }

        return strtolower((string) $fallbackMime);
    }

    protected function validateImage(string $realPath, string $mime, int $size, int $index): void
    {
        if ($size <= 0 || $size > self::MAX_IMAGE_SIZE_BYTES) {
            throw ValidationException::withMessages([
                "media.{$index}" => ['Ukuran foto maksimal 5 MB per file.'],
            ]);
        }

        $imageInfo = @getimagesize($realPath);
        if ($imageInfo === false || empty($imageInfo[0]) || empty($imageInfo[1])) {
            throw ValidationException::withMessages([
                "media.{$index}" => ['Konten file foto tidak valid atau rusak.'],
            ]);
        }

        $detectedImageMime = strtolower((string) ($imageInfo['mime'] ?? ''));
        if (!in_array($detectedImageMime, self::ALLOWED_IMAGE_MIMES, true)) {
            throw ValidationException::withMessages([
                "media.{$index}" => ['Format foto harus JPG, JPEG, PNG, atau WebP.'],
            ]);
        }
    }

    protected function validateVideo(string $realPath, string $mime, int $size, int $index): void
    {
        if ($size <= 0 || $size > self::MAX_VIDEO_SIZE_BYTES) {
            throw ValidationException::withMessages([
                "media.{$index}" => ['Ukuran video maksimal 30 MB per file.'],
            ]);
        }

        $duration = $this->getVideoDurationSeconds($realPath, $mime);
        if ($duration === null) {
            throw ValidationException::withMessages([
                "media.{$index}" => ['File video tidak valid atau durasinya tidak dapat diverifikasi.'],
            ]);
        }

        if ($duration <= 0 || $duration > self::MAX_VIDEO_DURATION_SECONDS) {
            throw ValidationException::withMessages([
                "media.{$index}" => ['Durasi video maksimal ' . self::MAX_VIDEO_DURATION_SECONDS . ' detik.'],
            ]);
        }
    }

    /**
     * Parse video duration in seconds for MP4 and WebM without external dependencies.
     */
    protected function getVideoDurationSeconds(string $realPath, string $mime): ?float
    {
        if ($mime === 'video/mp4') {
            $duration = $this->parseMp4Duration($realPath);
            if ($duration !== null) {
                return $duration;
            }
        } elseif ($mime === 'video/webm') {
            $duration = $this->parseWebmDuration($realPath);
            if ($duration !== null) {
                return $duration;
            }
        }

        return $this->probeDurationWithFfprobe($realPath);
    }

    protected function parseMp4Duration(string $realPath): ?float
    {
        $handle = @fopen($realPath, 'rb');
        if (!$handle) {
            return null;
        }

        try {
            $fileSize = filesize($realPath);
            if ($fileSize === false || $fileSize < 16) {
                return null;
            }

            // Verify ftyp box at start or scan top-level atoms for moov
            $offset = 0;
            while ($offset + 8 <= $fileSize) {
                fseek($handle, $offset);
                $header = fread($handle, 8);
                if ($header === false || strlen($header) < 8) {
                    break;
                }

                $boxSize = unpack('N', substr($header, 0, 4))[1];
                $boxType = substr($header, 4, 4);
                $headerSize = 8;

                if ($boxSize === 1) {
                    $ext = fread($handle, 8);
                    if ($ext === false || strlen($ext) < 8) {
                        break;
                    }
                    $parts = unpack('N2', $ext);
                    $boxSize = ($parts[1] * 4294967296) + $parts[2];
                    $headerSize = 16;
                } elseif ($boxSize === 0) {
                    $boxSize = $fileSize - $offset;
                }

                if ($boxSize < $headerSize) {
                    break;
                }

                if ($boxType === 'moov') {
                    return $this->findMvhdDuration($handle, $offset + $headerSize, $offset + $boxSize);
                }

                $offset += $boxSize;
            }
        } finally {
            fclose($handle);
        }

        return null;
    }

    /**
     * @param resource $handle
     */
    protected function findMvhdDuration($handle, int $start, int $end): ?float
    {
        $offset = $start;
        while ($offset + 8 <= $end) {
            fseek($handle, $offset);
            $header = fread($handle, 8);
            if ($header === false || strlen($header) < 8) {
                break;
            }

            $boxSize = unpack('N', substr($header, 0, 4))[1];
            $boxType = substr($header, 4, 4);
            $headerSize = 8;

            if ($boxSize === 1) {
                $ext = fread($handle, 8);
                if ($ext === false || strlen($ext) < 8) {
                    break;
                }
                $parts = unpack('N2', $ext);
                $boxSize = ($parts[1] * 4294967296) + $parts[2];
                $headerSize = 16;
            } elseif ($boxSize === 0) {
                $boxSize = $end - $offset;
            }

            if ($boxSize < $headerSize) {
                break;
            }

            if ($boxType === 'mvhd') {
                fseek($handle, $offset + $headerSize);
                $data = fread($handle, 32);
                if ($data === false || strlen($data) < 20) {
                    return null;
                }

                $version = ord($data[0]);
                if ($version === 0) {
                    $timescale = unpack('N', substr($data, 12, 4))[1];
                    $duration = unpack('N', substr($data, 16, 4))[1];
                } elseif ($version === 1 && strlen($data) >= 32) {
                    $timescale = unpack('N', substr($data, 20, 4))[1];
                    $durParts = unpack('N2', substr($data, 24, 8));
                    $duration = ($durParts[1] * 4294967296) + $durParts[2];
                } else {
                    return null;
                }

                if ($timescale > 0) {
                    return $duration / $timescale;
                }

                return null;
            }

            $offset += $boxSize;
        }

        return null;
    }

    protected function parseWebmDuration(string $realPath): ?float
    {
        $handle = @fopen($realPath, 'rb');
        if (!$handle) {
            return null;
        }

        try {
            // Read the first 64 KB where EBML header and Segment Info live
            $data = fread($handle, 65536);
            if ($data === false || strlen($data) < 16) {
                return null;
            }

            // Check EBML header magic bytes: 0x1A 0x45 0xDF 0xA3
            if (substr($data, 0, 4) !== "\x1A\x45\xDF\xA3") {
                return null;
            }

            // Locate Info element (0x15 0x49 0xA9 0x66)
            $infoPos = strpos($data, "\x15\x49\xA9\x66");
            if ($infoPos === false) {
                return null;
            }

            $pos = $infoPos + 4;
            $infoSizeInfo = $this->readEbmlVint($data, $pos);
            if ($infoSizeInfo === null) {
                return null;
            }

            [$infoSize, $lenBytes] = $infoSizeInfo;
            $pos += $lenBytes;
            $infoEnd = min(strlen($data), $pos + $infoSize);

            $timecodeScale = 1000000; // default 1ms in ns
            $rawDuration = null;

            while ($pos < $infoEnd) {
                $idInfo = $this->readEbmlId($data, $pos);
                if ($idInfo === null) {
                    break;
                }
                [$elementId, $idLen] = $idInfo;
                $pos += $idLen;

                $sizeInfo = $this->readEbmlVint($data, $pos);
                if ($sizeInfo === null) {
                    break;
                }
                [$elementSize, $sizeLen] = $sizeInfo;
                $pos += $sizeLen;

                if ($pos + $elementSize > strlen($data)) {
                    break;
                }

                $payload = substr($data, $pos, $elementSize);

                if ($elementId === "\x2A\xD7\xB1") {
                    // TimecodeScale (unsigned int BE)
                    $val = 0;
                    for ($i = 0; $i < strlen($payload); $i++) {
                        $val = ($val << 8) | ord($payload[$i]);
                    }
                    if ($val > 0) {
                        $timecodeScale = $val;
                    }
                } elseif ($elementId === "\x44\x89") {
                    // Duration (float 32-bit or 64-bit BE)
                    if ($elementSize === 4) {
                        $rawDuration = unpack('G', $payload)[1];
                    } elseif ($elementSize === 8) {
                        $rawDuration = unpack('E', $payload)[1];
                    }
                }

                $pos += $elementSize;
            }

            if ($rawDuration !== null && $rawDuration > 0) {
                return ($rawDuration * $timecodeScale) / 1000000000.0;
            }
        } finally {
            fclose($handle);
        }

        return null;
    }

    /**
     * @return array{0: string, 1: int}|null
     */
    protected function readEbmlId(string $data, int $offset): ?array
    {
        if ($offset >= strlen($data)) {
            return null;
        }
        $first = ord($data[$offset]);
        $len = 1;
        $mask = 0x80;
        while ($len <= 4 && ($first & $mask) === 0) {
            $mask >>= 1;
            $len++;
        }
        if ($len > 4 || $offset + $len > strlen($data)) {
            return null;
        }

        return [substr($data, $offset, $len), $len];
    }

    /**
     * @return array{0: int, 1: int}|null
     */
    protected function readEbmlVint(string $data, int $offset): ?array
    {
        if ($offset >= strlen($data)) {
            return null;
        }
        $first = ord($data[$offset]);
        $len = 1;
        $mask = 0x80;
        while ($len <= 8 && ($first & $mask) === 0) {
            $mask >>= 1;
            $len++;
        }
        if ($len > 8 || $offset + $len > strlen($data)) {
            return null;
        }

        $value = $first & (~$mask);
        for ($i = 1; $i < $len; $i++) {
            $value = ($value << 8) | ord($data[$offset + $i]);
        }

        return [$value, $len];
    }

    protected function probeDurationWithFfprobe(string $realPath): ?float
    {
        if (!function_exists('exec')) {
            return null;
        }

        $cmd = 'ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 ' . escapeshellarg($realPath) . ' 2>&1';
        $output = [];
        $code = 1;
        @exec($cmd, $output, $code);
        if ($code === 0 && !empty($output[0]) && is_numeric(trim($output[0]))) {
            return (float) trim($output[0]);
        }

        return null;
    }
}
