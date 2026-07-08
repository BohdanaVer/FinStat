package com.finstat.backend.coefficients.dto;

import java.math.BigDecimal;

public record PeriodChangeRequest(String validFrom, String validTo, BigDecimal value) {}
