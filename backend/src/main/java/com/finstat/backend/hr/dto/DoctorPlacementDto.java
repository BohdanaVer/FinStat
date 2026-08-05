package com.finstat.backend.hr.dto;

import java.util.UUID;

/**
 * Розташування лікаря на конкретний місяць: відділення (для групування у зведеному звіті)
 * + порядки для сортування (порядок відділення та порядок лікаря всередині відділення).
 */
public record DoctorPlacementDto(
        UUID departmentId,
        String departmentName,
        int departmentOrder,
        int doctorOrder
) {}
