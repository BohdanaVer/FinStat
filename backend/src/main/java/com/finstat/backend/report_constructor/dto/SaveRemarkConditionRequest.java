package com.finstat.backend.report_constructor.dto;

import java.util.Map;

/** The SpEL condition is derived server-side from {@code conditionAst}. */
public record SaveRemarkConditionRequest(boolean neverAppears, Map<String, Object> conditionAst) {}
