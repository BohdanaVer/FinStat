package com.finstat.backend.coefficients.dto;

import java.util.List;
import java.util.UUID;

public record MapEntryDto(
        UUID id,
        String mapKey,
        boolean isDeleted,
        String deletedFrom,
        List<MapPeriodDto> periods
) {}
