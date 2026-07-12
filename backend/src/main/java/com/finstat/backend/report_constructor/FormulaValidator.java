package com.finstat.backend.report_constructor;

import com.finstat.backend.coefficients.CoefficientService;
import com.finstat.backend.coefficients.dto.CoefficientDefinitionDto;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Semantic validation of a formula AST before it is compiled and stored.
 * Structural completeness (filled slots, non-empty operands) is enforced by {@link FormulaCompiler}
 * while it walks the tree; this validator adds:
 * <ul>
 *   <li>root-type check — a calculated column must be numeric, a condition/filter must be boolean;</li>
 *   <li>coefficient reference check — referenced coefficients exist in the package with the right type
 *       (SCALAR/MAP/LIST/TEXT). Skipped when {@code packageCode} is null (the global row filter).</li>
 * </ul>
 * The block editor already constrains choices to valid coefficients, so these checks are a backstop
 * for the advanced (RAW) mode and direct API use.
 */
@Component
@RequiredArgsConstructor
class FormulaValidator {

    private final CoefficientService coefficientService;

    private static final Set<String> BOOLEAN_TYPES = Set.of(
            "GT", "GE", "LT", "LE", "EQ", "NE", "AND", "OR", "NOT",
            "IN_LIST", "STARTS_WITH_ANY", "CONTAINS", "ARRAY_CONTAINS", "IS_NULL");

    void validate(Map<String, Object> ast, String packageCode, boolean booleanRoot) {
        if (ast == null || ast.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Формула порожня");
        }
        validateRootType(ast, booleanRoot);

        if (packageCode != null) {
            Map<String, String> coeffTypes = coefficientService.getByPackage(packageCode).stream()
                    .collect(Collectors.toMap(c -> c.internalKey(), c -> c.coeffType(), (a, b) -> a));
            walk(ast, coeffTypes);
        }
    }

    private void validateRootType(Map<String, Object> ast, boolean booleanRoot) {
        Object t = ast.get("type");
        String type = t != null ? t.toString() : (ast.get("raw") != null ? "RAW" : null);
        if (type == null) return; // compiler will report the missing type

        if ("RAW".equals(type)) return; // expert mode — trust the author

        // BOOL = literal так/ні; COL = a boolean data field used directly as a condition (напр. stat_inclusion).
        // Both are kept out of BOOLEAN_TYPES so they stay valid in numeric formulas too; a column's real type
        // can't be known here, so this is a trusting backstop (the editor only offers boolean fields in bool slots).
        boolean isBoolean = BOOLEAN_TYPES.contains(type) || "IF".equals(type) || "BOOL".equals(type) || "COL".equals(type);
        if (booleanRoot && !isBoolean) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Умова має давати відповідь «так/ні». Почніть з порівняння або перевірки.");
        }
        if (!booleanRoot && BOOLEAN_TYPES.contains(type)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Формула колонки має давати число, а не відповідь «так/ні».");
        }
    }

    private void walk(Object value, Map<String, String> coeffTypes) {
        if (value instanceof Map<?, ?> map) {
            @SuppressWarnings("unchecked")
            Map<String, Object> node = (Map<String, Object>) map;
            if (node.get("type") != null) {
                checkCoefficient(node, coeffTypes);
            }
            node.values().forEach(v -> walk(v, coeffTypes));
        } else if (value instanceof List<?> list) {
            list.forEach(v -> walk(v, coeffTypes));
        }
    }

    private void checkCoefficient(Map<String, Object> node, Map<String, String> coeffTypes) {
        String type = node.get("type").toString();
        switch (type) {
            case "COEF"            -> requireCoeff(node.get("key"), "SCALAR", coeffTypes);
            case "TEXTCOEF"        -> requireCoeff(node.get("key"), "TEXT", coeffTypes);
            case "MAPVAL"          -> requireCoeff(node.get("coef"), "MAP", coeffTypes);
            case "IN_LIST"         -> requireCoeff(node.get("coef"), "LIST", coeffTypes);
            case "STARTS_WITH_ANY" -> requireCoeffAnyOf(node.get("coefKeys"), Set.of("LIST", "MAP"), coeffTypes);
            default -> { /* no coefficient reference on this node */ }
        }
    }

    private void requireCoeff(Object key, String expectedType, Map<String, String> coeffTypes) {
        String actual = lookup(key, coeffTypes);
        if (!expectedType.equals(actual)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Обраний коефіцієнт не підходить для цієї операції.");
        }
    }

    private void requireCoeffAnyOf(Object key, Set<String> expectedTypes, Map<String, String> coeffTypes) {
        String actual = lookup(key, coeffTypes);
        if (!expectedTypes.contains(actual)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Обраний коефіцієнт не підходить для цієї операції.");
        }
    }

    private String lookup(Object key, Map<String, String> coeffTypes) {
        if (key == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Не обрано коефіцієнт у формулі.");
        }
        String actual = coeffTypes.get(key.toString());
        if (actual == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "У формулі використано коефіцієнт, якого немає в цьому пакеті.");
        }
        return actual;
    }
}
