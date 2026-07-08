package com.finstat.backend.coefficients.dto;

import java.math.BigDecimal;
import java.util.Map;

public record EditMapPeriodValuesRequest(Map<String, BigDecimal> values) {}
