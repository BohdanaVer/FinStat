package com.finstat.backend.hr.dto;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

/**
 * Рядок плану на лікаря.
 * basePlan (Q)          — сума внесків усіх професій
 * headAdjustedPlan (R)  — Q/2 якщо завідувач, інакше Q
 * finalPlan             — R × (робочіДні − пропускДні) / робочіДні
 */
public record PlanRowDto(
        UUID doctorId,
        String fullName,
        boolean isHead,
        List<PlanProfessionDto> professions,
        BigDecimal basePlan,
        BigDecimal headAdjustedPlan,
        int workingDays,
        int absenceDays,
        int vacationDays,
        int sickDays,
        int businessTripDays,
        BigDecimal finalPlan
) {}
