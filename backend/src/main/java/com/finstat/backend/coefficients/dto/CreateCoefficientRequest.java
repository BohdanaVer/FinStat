package com.finstat.backend.coefficients.dto;

import java.math.BigDecimal;

public record CreateCoefficientRequest(
        String packageCode,
        String displayName,
        String coeffType,
        String mapKeyLabel,
        String[] mapValueLabels,
        BigDecimal initialValue,
        String initialTextValue
) {}
