package com.finstat.backend.report_constructor.dto;

import java.util.Map;
import java.util.UUID;

public record TemplateDto(UUID id, String name, boolean isMain, String rowFilterExpr, Map<String, Object> rowFilterAst) {}
