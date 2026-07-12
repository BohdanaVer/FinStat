package com.finstat.backend.report_constructor;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;

/**
 * Compiles a structured formula AST (stored as JSONB in the *_ast columns) into a Spring-EL
 * string for {@link FormulaEngine}. The AST — authored via the visual block editor — is the
 * single source of truth; the SpEL string is a derived artifact stored in *_expression.
 * See feature_04 §B2.
 *
 * <p>Every node is a {@code Map<String,Object>} with a {@code "type"} discriminator. The set of
 * node types maps 1:1 onto {@link CoeffFunctions} + SpEL operators, so the evaluation engine is
 * left untouched. A {@code RAW} node (advanced mode) passes its SpEL through verbatim.
 */
@Component
class FormulaCompiler {

    // Precedence — higher binds tighter; used to emit minimal parentheses.
    private static final int P_IF = 1, P_OR = 2, P_AND = 3, P_CMP = 4, P_ADD = 5, P_MUL = 6, P_NOT = 7, P_ATOM = 8;

    private record Compiled(String expr, int prec) {}

    /** Compile the root node into a SpEL expression string. */
    String compile(Map<String, Object> ast) {
        if (ast == null || ast.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Формула порожня");
        }
        return compileNode(ast).expr();
    }

    private String compile(Map<String, Object> node, int minPrec) {
        Compiled c = compileNode(node);
        return c.prec() < minPrec ? "(" + c.expr() + ")" : c.expr();
    }

    private Compiled compileNode(Map<String, Object> node) {
        String type = type(node);
        return switch (type) {
            case "NUM"      -> new Compiled(numLiteral(node), P_ATOM);
            case "TEXT"     -> new Compiled("'" + escape(str(node, "value")) + "'", P_ATOM);
            case "NULL"     -> new Compiled("null", P_ATOM);
            case "BOOL"     -> new Compiled(boolLiteral(node), P_ATOM);
            case "COL"      -> new Compiled("#" + str(node, "key"), P_ATOM);
            case "COEF"     -> new Compiled("#coeffFns.scalarCoef(#pkg,'" + escape(str(node, "key")) + "',#target_period)", P_ATOM);
            case "TEXTCOEF" -> new Compiled("#coeffFns.textCoef(#pkg,'" + escape(str(node, "key")) + "',#target_period)", P_ATOM);
            case "MAPVAL"   -> new Compiled("#coeffFns.mapCoef(#pkg,'" + escape(str(node, "coef")) + "','"
                    + escape(str(node, "field")) + "'," + compile(child(node, "byKey"), 0) + ",#target_period)", P_ATOM);

            case "ADD" -> nary(node, "+", P_ADD, false);
            case "SUB" -> nary(node, "-", P_ADD, true);
            case "MUL" -> nary(node, "*", P_MUL, false);
            case "DIV" -> nary(node, "/", P_MUL, true);

            case "GT" -> cmp(node, ">");
            case "GE" -> cmp(node, ">=");
            case "LT" -> cmp(node, "<");
            case "LE" -> cmp(node, "<=");
            case "EQ" -> cmp(node, "==");
            case "NE" -> cmp(node, "!=");

            case "AND" -> nary(node, "&&", P_AND, false);
            case "OR"  -> nary(node, "||", P_OR, false);
            case "NOT" -> new Compiled("!(" + compile(child(node, "operand"), 0) + ")", P_NOT);

            case "IF" -> new Compiled(compile(child(node, "condition"), P_OR) + " ? "
                    + compile(child(node, "then"), P_OR) + " : "
                    + compile(child(node, "else"), P_IF), P_IF);

            case "IN_LIST" -> new Compiled("#coeffFns.isInList(#pkg,'" + escape(str(node, "coef")) + "',"
                    + compile(child(node, "byKey"), 0) + ",#target_period)", P_ATOM);
            case "STARTS_WITH_ANY" -> new Compiled("#coeffFns.startsWithAny(" + compile(child(node, "text"), 0)
                    + ",#coeffFns.mapKeys(#pkg,'" + escape(str(node, "coefKeys")) + "',#target_period))", P_ATOM);
            case "CONTAINS" -> new Compiled("#coeffFns.contains(" + compile(child(node, "text"), 0) + ","
                    + compile(child(node, "substring"), 0) + ")", P_ATOM);
            case "ARRAY_LEN" -> new Compiled("#coeffFns.arrayLength(" + compile(child(node, "array"), 0) + ")", P_ATOM);
            case "ARRAY_CONTAINS" -> new Compiled("#coeffFns.arrayContains(" + compile(child(node, "array"), 0) + ","
                    + compile(child(node, "value"), 0) + ")", P_ATOM);
            case "IS_NULL" -> new Compiled("#coeffFns.isNull(" + compile(child(node, "operand"), 0) + ")", P_ATOM);
            case "COALESCE" -> new Compiled("#coeffFns.coalesce(" + compile(child(node, "value"), 0) + ","
                    + compile(child(node, "fallback"), 0) + ")", P_ATOM);

            // Reference to another (already-computed) column's value — injected into the context by calculate().
            case "REF" -> new Compiled("#" + refVar(str(node, "columnId")), P_ATOM);

            // Advanced mode / legacy {raw:"..."} — pass SpEL through, wrapped so it can't rebind if ever embedded.
            case "RAW" -> new Compiled("(" + rawExpr(node) + ")", P_ATOM);

            default -> throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Невідомий тип блоку: " + type);
        };
    }

    private Compiled nary(Map<String, Object> node, String op, int prec, boolean nonAssociative) {
        List<Map<String, Object>> ops = operands(node);
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < ops.size(); i++) {
            if (i > 0) sb.append(' ').append(op).append(' ');
            int childMin = (nonAssociative && i > 0) ? prec + 1 : prec;
            sb.append(compile(ops.get(i), childMin));
        }
        // A single operand collapses to just that operand's own precedence.
        return new Compiled(sb.toString(), ops.size() == 1 ? P_ATOM : prec);
    }

    private Compiled cmp(Map<String, Object> node, String op) {
        return new Compiled(compile(child(node, "left"), P_CMP) + " " + op + " "
                + compile(child(node, "right"), P_CMP + 1), P_CMP);
    }

    // ── field extraction ──────────────────────────────────────────────────────

    private static String type(Map<String, Object> node) {
        Object t = node.get("type");
        if (t == null && node.get("raw") != null) return "RAW"; // legacy {raw:"..."}
        if (t == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Блок без типу");
        return t.toString();
    }

    private static String rawExpr(Map<String, Object> node) {
        Object e = node.get("expr") != null ? node.get("expr") : node.get("raw");
        if (e == null || e.toString().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Порожній розширений вираз");
        }
        return e.toString().trim();
    }

    private static String numLiteral(Map<String, Object> node) {
        Object v = node.get("value");
        if (v == null || v.toString().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Не введено число");
        }
        return v.toString().trim();
    }

    private static String boolLiteral(Map<String, Object> node) {
        Object v = node.get("value");
        if (v == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Не задано булеве значення");
        return Boolean.parseBoolean(v.toString()) ? "true" : "false";
    }

    private static String str(Map<String, Object> node, String field) {
        Object v = node.get(field);
        if (v == null || v.toString().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Не заповнено всі поля у формулі");
        }
        return v.toString();
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> child(Map<String, Object> node, String field) {
        Object v = node.get(field);
        if (!(v instanceof Map)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Не заповнено всі поля у формулі");
        }
        return (Map<String, Object>) v;
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> operands(Map<String, Object> node) {
        Object v = node.get("operands");
        if (!(v instanceof List<?> list) || list.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Операція без доданків");
        }
        return (List<Map<String, Object>>) v;
    }

    /** SpEL string-literal escaping: a single quote is doubled inside a '...' literal. */
    private static String escape(String s) {
        return s.replace("'", "''");
    }

    /** Context variable name that holds a column's computed value (used by REF and by calculate()). */
    static String refVar(String columnId) {
        return "c_" + columnId.replace("-", "_");
    }
}
