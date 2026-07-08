package com.finstat.backend.report_constructor.dto;

import java.util.Map;
import java.util.UUID;

public record FormulaPeriodDto(UUID id, String packageCode, String validFrom, String validTo,
                               String formulaExpression, Map<String, Object> formulaAst) {}
