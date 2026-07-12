package com.finstat.backend.hr.dto;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

/** Відділення з рядками плану та підсумком по відділенню. */
public record PlanDepartmentDto(
        UUID id,
        String name,
        List<PlanRowDto> rows,
        BigDecimal totalPlan
) {}
