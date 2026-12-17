<?php

namespace App\Exceptions;

use RuntimeException;

class RajaOngkirException extends RuntimeException
{
    protected int $statusCode;
    protected string $errorCode;

    public function __construct(
        string $message,
        int $statusCode = 502,
        string $errorCode = 'RAJAONGKIR_ERROR',
        ?\Throwable $previous = null
    ) {
        parent::__construct($message, 0, $previous);
        $this->statusCode = $statusCode;
        $this->errorCode = $errorCode;
    }

    public function getStatusCode(): int
    {
        return $this->statusCode;
    }

    public function getErrorCode(): string
    {
        return $this->errorCode;
    }
}
