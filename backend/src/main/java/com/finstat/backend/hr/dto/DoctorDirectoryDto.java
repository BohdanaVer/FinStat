package com.finstat.backend.hr.dto;

import java.util.List;
import java.util.UUID;

/**
 * Довідник лікарів для вибору (напр. при мапінгу на імпорті): відділення у порядку
 * з Кадрів, у кожному — лікарі у порядку; плюс лікарі без відділення.
 * Резолвиться на поточний місяць.
 */
public record DoctorDirectoryDto(List<Dept> departments, List<DoctorRefDto> unassigned) {
    public record Dept(UUID id, String name, List<DoctorRefDto> doctors) {}
}
