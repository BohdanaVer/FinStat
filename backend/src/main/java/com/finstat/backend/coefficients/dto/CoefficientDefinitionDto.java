package com.finstat.backend.coefficients.dto;

import java.util.List;
import java.util.UUID;

public record CoefficientDefinitionDto(
        UUID id,
        String packageCode,
        String internalKey,
        String displayName,
        String coeffType,
        String mapKeyLabel,
        String[] mapValueLabels,
        boolean isDeleted,
        String deletedFrom,
        UUID entryGroupId,
        List<String> sharedWithPackages
) {}
