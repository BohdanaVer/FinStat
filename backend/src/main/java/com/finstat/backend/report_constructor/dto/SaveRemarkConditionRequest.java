package com.finstat.backend.report_constructor.dto;

import java.util.Map;

public record SaveRemarkConditionRequest(boolean neverAppears, String conditionExpression,
                                         Map<String, Object> conditionAst) {}
