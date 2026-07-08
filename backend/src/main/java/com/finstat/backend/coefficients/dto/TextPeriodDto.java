package com.finstat.backend.coefficients.dto;

import java.util.UUID;

public record TextPeriodDto(UUID id, String validFrom, String validTo, String value) {}
