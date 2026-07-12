package com.finstat.backend.hr.dto;

import java.util.List;
import java.util.UUID;

/** Відділення з його лікарями, резолвнутими на обраний місяць. */
public record DepartmentBoardDto(UUID id, String name, int displayOrder, List<DoctorDto> doctors) {}
