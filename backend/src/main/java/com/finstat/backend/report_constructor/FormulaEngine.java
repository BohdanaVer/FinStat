package com.finstat.backend.report_constructor;

import com.finstat.backend.import_excel.MedicalCase;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.expression.EvaluationContext;
import org.springframework.expression.Expression;
import org.springframework.expression.ExpressionParser;
import org.springframework.expression.spel.standard.SpelExpressionParser;
import org.springframework.expression.spel.support.StandardEvaluationContext;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.Map;

@Slf4j
@Component
@RequiredArgsConstructor
class FormulaEngine {

    private final CoeffFunctions coeffFns;
    private final ExpressionParser parser = new SpelExpressionParser();

    EvaluationContext buildContext(MedicalCase mc, String packageCode, String targetPeriod) {
        StandardEvaluationContext ctx = new StandardEvaluationContext();

        // Core MedicalCase fields — single source of truth in MedicalCase.toCoreFieldMap()
        mc.toCoreFieldMap().forEach(ctx::setVariable);

        // Computed context variables
        ctx.setVariable("target_period", targetPeriod);
        ctx.setVariable("pkg", packageCode);

        // Dynamic data entries
        Map<String, Object> dynamicData = mc.getDynamicData();
        if (dynamicData != null) {
            dynamicData.forEach(ctx::setVariable);
        }

        // CoeffFunctions helper bean
        ctx.setVariable("coeffFns", coeffFns);

        return ctx;
    }

    BigDecimal evaluate(Expression expr, EvaluationContext ctx) {
        try {
            Object result = expr.getValue(ctx);
            if (result == null) return null;
            if (result instanceof BigDecimal bd) return bd;
            if (result instanceof Number n) return new BigDecimal(n.toString());
            return new BigDecimal(result.toString());
        } catch (Exception e) {
            log.warn("Formula evaluation failed for expression '{}': {}", expr.getExpressionString(), e.getMessage());
            return null;
        }
    }

    boolean evaluateBoolean(String expression, EvaluationContext ctx) {
        if (expression == null || expression.isBlank()) return false;
        try {
            Expression expr = parser.parseExpression(expression);
            Boolean result = expr.getValue(ctx, Boolean.class);
            return Boolean.TRUE.equals(result);
        } catch (Exception e) {
            log.warn("Boolean evaluation failed for expression '{}': {}", expression, e.getMessage());
            return false;
        }
    }
}
