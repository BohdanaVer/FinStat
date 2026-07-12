package com.finstat.backend.hr.dto;

import java.math.BigDecimal;
import java.util.UUID;

public record NormPeriodDto(
        UUID id,
        String validFrom,
        String validTo,
        BigDecimal dailyNorm,
        BigDecimal treatmentDuration,
        boolean multiplyByDays
) {}
