package com.finstat.backend.report_constructor;

import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;

/**
 * Verifies AST → SpEL compilation. FormulaCompiler is a pure component (no Spring wiring),
 * so it is exercised directly. The expected strings match the real formulas the engine already runs.
 */
class FormulaCompilerTest {

    private final FormulaCompiler compiler = new FormulaCompiler();

    private static Map<String, Object> n(String type) {
        Map<String, Object> m = new HashMap<>();
        m.put("type", type);
        return m;
    }
    private static Map<String, Object> col(String key)  { Map<String, Object> m = n("COL");  m.put("key", key);   return m; }
    private static Map<String, Object> num(String v)     { Map<String, Object> m = n("NUM");  m.put("value", v);   return m; }
    private static Map<String, Object> coef(String key)  { Map<String, Object> m = n("COEF"); m.put("key", key);   return m; }

    @SafeVarargs
    private static Map<String, Object> nary(String type, Map<String, Object>... ops) {
        Map<String, Object> m = n(type);
        m.put("operands", new ArrayList<>(Arrays.asList(ops)));
        return m;
    }
    private static Map<String, Object> cmp(String type, Map<String, Object> l, Map<String, Object> r) {
        Map<String, Object> m = n(type);
        m.put("left", l);
        m.put("right", r);
        return m;
    }
    private static Map<String, Object> bool(boolean v) { Map<String, Object> m = n("BOOL"); m.put("value", v); return m; }
    private static Map<String, Object> not(Map<String, Object> op) { Map<String, Object> m = n("NOT"); m.put("operand", op); return m; }
    private static Map<String, Object> ref(String columnId) { Map<String, Object> m = n("REF"); m.put("columnId", columnId); return m; }

    @Test
    void compilesRefToContextVariable() {
        // REF на іншу колонку → змінна контексту, яку інжектить calculate()
        assertEquals("#c_11111111_2222_3333", compiler.compile(ref("11111111-2222-3333")));
        // REF всередині арифметики
        assertEquals("#c_a_b + 1", compiler.compile(nary("ADD", ref("a-b"), num("1"))));
    }

    @Test
    void compilesBooleanFieldEqualsTrue() {
        // «Внесено до статистики = Так»
        assertEquals("#stat_inclusion == true", compiler.compile(cmp("EQ", col("stat_inclusion"), bool(true))));
    }

    @Test
    void compilesBareBooleanFieldAndNegation() {
        assertEquals("#stat_inclusion", compiler.compile(col("stat_inclusion")));
        assertEquals("!(#report_inclusion)", compiler.compile(not(col("report_inclusion"))));
    }

    @Test
    void compilesPackage25PenaltyToKnownGoodSpel() {
        // ЯКЩО тривалість ≥ 14 — база × коеф.стац., інакше база × (коеф.стац. − коеф.зниж. × (14 − тривалість))
        Map<String, Object> ast = n("IF");
        ast.put("condition", cmp("GE", col("treatment_duration"), num("14")));
        ast.put("then", nary("MUL", coef("base_rate"), coef("coef_stat")));
        ast.put("else", nary("MUL", coef("base_rate"),
                nary("SUB", coef("coef_stat"),
                        nary("MUL", coef("coef_down"), nary("SUB", num("14"), col("treatment_duration"))))));

        String expected = "#treatment_duration >= 14 ? "
                + "#coeffFns.scalarCoef(#pkg,'base_rate',#target_period) * #coeffFns.scalarCoef(#pkg,'coef_stat',#target_period) : "
                + "#coeffFns.scalarCoef(#pkg,'base_rate',#target_period) * "
                + "(#coeffFns.scalarCoef(#pkg,'coef_stat',#target_period) - "
                + "#coeffFns.scalarCoef(#pkg,'coef_down',#target_period) * (14 - #treatment_duration))";

        assertEquals(expected, compiler.compile(ast));
    }

    @Test
    void compilesMapValueLookup() {
        Map<String, Object> mapval = n("MAPVAL");
        mapval.put("coef", "adsg");
        mapval.put("field", "weight_coef");
        mapval.put("byKey", col("service_code"));

        assertEquals("#coeffFns.mapCoef(#pkg,'adsg','weight_coef',#service_code,#target_period)",
                compiler.compile(mapval));
    }

    @Test
    void wrapsMulOverAddWithParentheses() {
        // base × (a + b) must keep the parentheses; a + b × c must not add any.
        Map<String, Object> ast = nary("MUL", coef("base_rate"), nary("ADD", coef("a"), coef("b")));
        assertEquals("#coeffFns.scalarCoef(#pkg,'base_rate',#target_period) * "
                + "(#coeffFns.scalarCoef(#pkg,'a',#target_period) + #coeffFns.scalarCoef(#pkg,'b',#target_period))",
                compiler.compile(ast));
    }

    @Test
    void escapesStringLiterals() {
        Map<String, Object> text = n("TEXT");
        text.put("value", "О'Коннор");
        assertEquals("'О''Коннор'", compiler.compile(text));
    }

    @Test
    void rawPassesThroughWrapped() {
        Map<String, Object> ast = n("RAW");
        ast.put("expr", "#treatment_duration > 0");
        assertEquals("(#treatment_duration > 0)", compiler.compile(ast));
    }

    @Test
    void legacyRawObjectIsTreatedAsRaw() {
        Map<String, Object> legacy = new HashMap<>();
        legacy.put("raw", "#pkg == '3'");
        assertEquals("(#pkg == '3')", compiler.compile(legacy));
    }
}
