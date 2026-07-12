package com.finstat.backend.hr.dto;

import java.util.List;

/** Дошка "Відділення та лікарі" на місяць: відділення (у порядку) + лікарі без відділення. */
public record DoctorsBoardDto(List<DepartmentBoardDto> departments, List<DoctorDto> unassigned) {}
