package com.finstat.backend.report_constructor.dto;

import java.util.Map;
import java.util.UUID;

public record RemarkConditionDto(UUID id, String packageCode, boolean neverAppears,
                                 String conditionExpression, Map<String, Object> conditionAst) {}
