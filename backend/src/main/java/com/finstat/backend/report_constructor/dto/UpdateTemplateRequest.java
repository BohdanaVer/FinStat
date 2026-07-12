package com.finstat.backend.report_constructor.dto;

import java.util.Map;

/**
 * {@code rowFilterAst} is optional: null = leave the filter untouched (rename / set-main updates),
 * an empty AST ({@code {}} or {@code {"type":"EMPTY"}}) = clear it, otherwise it is compiled to SpEL.
 */
public record UpdateTemplateRequest(String name, Boolean isMain, Map<String, Object> rowFilterAst) {}
