package com.finstat.backend.report_constructor.dto;

import java.util.Map;

public record UpdateTemplateRequest(String name, Boolean isMain, String rowFilterExpr, Map<String, Object> rowFilterAst) {}
