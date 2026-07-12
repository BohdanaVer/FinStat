package com.finstat.backend.report_constructor.dto;

import java.util.Map;

/**
 * The SpEL is derived server-side from {@code formulaAst} (the block editor is the source of truth),
 * so the client sends only the AST.
 */
public record SaveFormulaRequest(String packageCode, String validFrom, String validTo,
                                 Map<String, Object> formulaAst) {}
