package com.finstat.backend.report_constructor.dto;

import java.util.Map;

public record SaveFormulaRequest(String packageCode, String validFrom, String validTo,
                                 String formulaExpression, Map<String, Object> formulaAst) {}
