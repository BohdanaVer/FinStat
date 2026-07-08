package com.finstat.backend.coefficients.dto;

import java.math.BigDecimal;
import java.util.Map;
import java.util.UUID;

public record MapPeriodDto(UUID id, String validFrom, String validTo, Map<String, BigDecimal> values) {}
