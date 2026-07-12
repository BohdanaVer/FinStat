package com.finstat.backend.hr.dto;

import java.util.List;
import java.util.UUID;

/** professions та isHead резолвнуті на обраний місяць. */
public record DoctorDto(
        UUID id,
        String fullName,
        String notes,
        int orderInDept,
        List<DoctorProfessionBriefDto> professions,
        boolean isHead
) {}
