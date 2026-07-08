package com.finstat.backend.coefficients.dto;

public record UpdateCoefficientMetaRequest(
        String displayName,
        String mapKeyLabel,
        String[] mapValueLabels
) {}
