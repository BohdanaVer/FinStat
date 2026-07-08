package com.finstat.backend.report_constructor;

import com.finstat.backend.coefficients.CoefficientService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.List;

@Slf4j
@Component
@RequiredArgsConstructor
class CoeffFunctions {

    private final CoefficientService coefficientService;

    // ─── Coefficient access ───────────────────────────────────────────────────

    public BigDecimal scalarCoef(String packageCode, String internalKey, String targetPeriod) {
        try {
            return coefficientService.getScalarValue(packageCode, internalKey, targetPeriod);
        } catch (Exception e) {
            log.warn("scalarCoef({}, {}, {}) failed: {}", packageCode, internalKey, targetPeriod, e.getMessage());
            return null;
        }
    }

    /** 5-arg: mapCoef(pkg, tableKey, fieldName, mapKey, period) */
    public BigDecimal mapCoef(String packageCode, String internalKey, String valueField, String mapKey, String targetPeriod) {
        try {
            return coefficientService.getMapValue(packageCode, internalKey, mapKey, valueField, targetPeriod);
        } catch (Exception e) {
            log.warn("mapCoef({}, {}, {}, {}, {}) failed: {}", packageCode, internalKey, valueField, mapKey, targetPeriod, e.getMessage());
            return null;
        }
    }

    /** Returns true if mapKey exists and is active in the LIST-type coefficient. */
    public boolean isInList(String packageCode, String internalKey, String mapKey, String targetPeriod) {
        try {
            return coefficientService.isInList(packageCode, internalKey, mapKey, targetPeriod);
        } catch (Exception e) {
            log.warn("isInList({}, {}, {}, {}) failed: {}", packageCode, internalKey, mapKey, targetPeriod, e.getMessage());
            return false;
        }
    }

    /** Returns string value of a TEXT-type coefficient active at targetPeriod. */
    public String textCoef(String packageCode, String internalKey, String targetPeriod) {
        try {
            return coefficientService.getTextValue(packageCode, internalKey, targetPeriod);
        } catch (Exception e) {
            log.warn("textCoef({}, {}, {}) failed: {}", packageCode, internalKey, targetPeriod, e.getMessage());
            return null;
        }
    }

    /** Returns all active map keys for a given coefficient at the target period.
     *  Use for prefix lists: #coeffFns.mapKeys(#pkg, 'ambulatory_list', #target_period) */
    public List<String> mapKeys(String packageCode, String internalKey, String targetPeriod) {
        try {
            return coefficientService.getActiveMapKeys(packageCode, internalKey, targetPeriod);
        } catch (Exception e) {
            log.warn("mapKeys({}, {}, {}) failed: {}", packageCode, internalKey, targetPeriod, e.getMessage());
            return List.of();
        }
    }

    // ─── String helpers ───────────────────────────────────────────────────────

    /** True if text starts with any of the given prefixes (e.g. ICD code check). */
    public boolean startsWithAny(String text, List<String> prefixes) {
        if (text == null || prefixes == null || prefixes.isEmpty()) return false;
        for (String p : prefixes) {
            if (text.startsWith(p)) return true;
        }
        return false;
    }

    public boolean contains(String text, String substring) {
        if (text == null || substring == null) return false;
        return text.contains(substring);
    }

    // ─── Array helpers ────────────────────────────────────────────────────────

    public int arrayLength(String[] arr) {
        return arr == null ? 0 : arr.length;
    }

    public boolean arrayContains(String[] arr, String value) {
        if (arr == null || value == null) return false;
        for (String s : arr) {
            if (value.equals(s)) return true;
        }
        return false;
    }

    // ─── Numeric helpers ──────────────────────────────────────────────────────

    /** Returns a if non-null, otherwise b. Needed because scalarCoef/mapCoef return null on miss. */
    public BigDecimal coalesce(BigDecimal a, BigDecimal b) {
        return a != null ? a : b;
    }

    public boolean isNull(Object value) {
        return value == null;
    }
}
