package com.finstat.backend.hr.dto;

import java.math.BigDecimal;

/** Створення професії з початковими нормами (діють від початку часів). */
public record CreateProfessionRequest(
        String name,
        BigDecimal dailyNorm,
        BigDecimal treatmentDuration,
        boolean multiplyByDays
) {}
