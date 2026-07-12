package com.finstat.backend.import_excel;

import jakarta.persistence.criteria.Expression;
import org.springframework.data.jpa.domain.Specification;

class MedicalCaseSpecs {

    static Specification<MedicalCase> byYear(Integer year) {
        return (root, q, cb) -> year == null ? cb.conjunction()
                : cb.equal(root.get("reportYear"), year);
    }

    static Specification<MedicalCase> byMonth(Integer month) {
        return (root, q, cb) -> month == null ? cb.conjunction()
                : cb.equal(root.get("reportMonth"), month);
    }

    /** Inclusive (year,month) range, compared as a single yyyy*100+mm key so it's one BETWEEN. */
    static Specification<MedicalCase> byPeriodRange(Integer yearFrom, Integer monthFrom, Integer yearTo, Integer monthTo) {
        return (root, q, cb) -> {
            if (yearFrom == null || monthFrom == null || yearTo == null || monthTo == null) {
                return cb.conjunction();
            }
            Expression<Integer> periodKey = cb.sum(cb.prod(root.get("reportYear"), 100), root.get("reportMonth"));
            return cb.between(periodKey, yearFrom * 100 + monthFrom, yearTo * 100 + monthTo);
        };
    }

    static Specification<MedicalCase> byDoctorName(String name) {
        return (root, q, cb) -> (name == null || name.isBlank()) ? cb.conjunction()
                : cb.like(cb.lower(root.get("doctorName")), "%" + name.toLowerCase() + "%");
    }

    static Specification<MedicalCase> byPackageCode(String code) {
        return (root, q, cb) -> (code == null || code.isBlank()) ? cb.conjunction()
                : cb.equal(root.get("packageCode"), code);
    }

    static Specification<MedicalCase> byMainDiagnosis(String code) {
        return (root, q, cb) -> (code == null || code.isBlank()) ? cb.conjunction()
                : cb.like(cb.lower(root.get("mainDiagnosis")), "%" + code.toLowerCase() + "%");
    }

    static Specification<MedicalCase> noDate() {
        return (root, q, cb) -> cb.or(
                cb.isNull(root.get("reportYear")),
                cb.isNull(root.get("reportMonth"))
        );
    }
}
