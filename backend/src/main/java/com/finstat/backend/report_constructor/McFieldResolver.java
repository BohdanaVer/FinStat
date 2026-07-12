package com.finstat.backend.report_constructor;

import com.finstat.backend.import_excel.MedicalCase;

import java.util.Map;

/**
 * Resolves a value from a MedicalCase by system key — core column first, then dynamic_data
 * (JSONB). Any field the user mapped during import (core or dynamic) can be used the same way,
 * e.g. as a RAW column's source key, or as an aggregate-report grouping/FIELD key.
 */
final class McFieldResolver {

    private McFieldResolver() {}

    static Object resolve(MedicalCase mc, String fieldKey) {
        if (fieldKey == null) return null;
        Map<String, Object> coreFields = mc.toCoreFieldMap();
        if (coreFields.containsKey(fieldKey)) return coreFields.get(fieldKey);
        Map<String, Object> dynamicData = mc.getDynamicData();
        return dynamicData != null ? dynamicData.get(fieldKey) : null;
    }
}
