package com.finstat.backend.hr.dto;

import java.math.BigDecimal;

/** Внесок однієї професії у план лікаря. */
public record PlanProfessionDto(
        String professionName,
        BigDecimal rate,
        BigDecimal planPerRate,
        BigDecimal planContribution
) {}
