package com.finstat.backend.coefficients.dto;

import java.math.BigDecimal;
import java.util.UUID;

public record ScalarPeriodDto(UUID id, String validFrom, String validTo, BigDecimal value) {}
