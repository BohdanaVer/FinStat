package com.finstat.backend.hr.dto;

import java.util.UUID;

public record DepartmentDto(UUID id, String name, int displayOrder) {}
