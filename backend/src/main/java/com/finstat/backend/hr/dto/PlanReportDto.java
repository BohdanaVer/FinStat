package com.finstat.backend.hr.dto;

import java.math.BigDecimal;
import java.util.List;

/** Звіт плану за місяць: відділення у заданому користувачем порядку + загальний підсумок. */
public record PlanReportDto(
        String month,
        int workingDays,
        List<PlanDepartmentDto> departments,
        BigDecimal grandTotal
) {}
