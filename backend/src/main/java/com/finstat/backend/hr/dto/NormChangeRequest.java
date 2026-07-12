package com.finstat.backend.hr.dto;

import java.math.BigDecimal;

/** Зміна норм професії на період [validFrom, validTo]; validTo == null = відкритий. */
public record NormChangeRequest(
        String validFrom,
        String validTo,
        BigDecimal dailyNorm,
        BigDecimal treatmentDuration,
        boolean multiplyByDays
) {}
